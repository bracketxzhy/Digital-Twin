import asyncio
import json
import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from threading import Event
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient

from backend.app.agents import JOBS, ScopedStore, scoped_store, workspace_for
from backend.app.config import Settings, get_settings
from backend.app.main import app
from backend.app.storage import AGENTS, MESSAGES, TwinStore, get_store, make_record


def headers(agent):
    return {"X-Agent-Id": agent["id"]}


class AgentTests(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        self.enterContext(patch("backend.app.agents.PROJECT_ROOT", self.root))
        self.store = self.enterContext(closing(TwinStore(self.root / "test.sqlite3")))
        settings = Settings(_env_file=None, ai_provider="openai-compatible", ai_base_url="https://dummy.invalid",
                            ai_model="dummy", ai_api_key="server-secret")
        self.enterContext(patch.dict(app.dependency_overrides, {
            get_store: lambda: self.store, get_settings: lambda: settings,
        }))
        self.requests = []
        self.answers = ["Peer suggestion", "Final synthesis"]

        async def provider(request):
            self.requests.append(json.loads(request.content))
            answer = self.answers.pop(0)
            if callable(answer):
                answer = await answer()
            if isinstance(answer, httpx.Response):
                return answer
            return httpx.Response(200, json={"choices": [{"message": {"content": answer}}]})

        client = httpx.AsyncClient
        transport = httpx.MockTransport(provider)
        self.enterContext(patch("httpx.AsyncClient", side_effect=lambda **kw: client(transport=transport, **kw)))
        self.client = self.enterContext(TestClient(app))
        self.home = self.client.get("/api/agents").json()["agent"]

    def create(self, source=None, **fields):
        result = self.client.post("/api/agents", headers=headers(source or self.home), json={
            "name": "Rowan", "role": "Garden planner", "workspace": "greenhouse", **fields,
        })
        self.assertEqual(result.status_code, 201, result.text)
        return result.json()

    def memory(self, agent, content, **fields):
        return self.client.post("/api/memories", headers=headers(agent), json={
            "title": "Orchard", "content": content, "category": "Personal Profile", **fields,
        }).json()

    def messages(self, agent):
        return self.client.get("/api/agents", headers=headers(agent)).json()["messages"]

    def send(self, receiver):
        result = self.client.post("/api/messages", json={"receiver_id": receiver["id"], "content": "Plan a garden"})
        self.assertEqual(result.status_code, 202, result.text)
        self.assertEqual(result.json()["status"], "processing")
        return result.json()

    def wait_for_jobs(self):
        async def join():
            jobs = [job for identity, job in JOBS.items() if identity[0] is self.store]
            await asyncio.wait_for(asyncio.gather(*jobs, return_exceptions=True), timeout=3)
        self.client.portal.call(join)

    def test_registry_scope_workspace_and_limit(self):
        self.assertEqual(self.home["id"], "home")
        for path in ("/api/twin", "/api/agents", "/api/events"):
            self.assertEqual(self.client.get(path, headers={"X-Agent-Id": "unknown"}).status_code, 404)
        for fields in ({"id": "home"}, {"api_key": "not-supported"}, {"workspace": "../other"},
                       {"workspace": "C:\\other"}, {"workspace": "NUL"}, {"workspace": "a" * 100}):
            result = self.client.post("/api/agents", json={"name": "A", "role": "B", **fields})
            self.assertEqual(result.status_code, 422)
        peer = self.create(new_zone=True, workspace=self.home["workspace"])
        self.assertNotEqual(self.home["zone_id"], peer["zone_id"])
        self.assertEqual(self.create(peer)["zone_id"], peer["zone_id"])
        self.create()
        self.assertEqual(self.client.post("/api/agents", json={"name": "Fifth", "role": "B"}).status_code, 409)
        registry = self.client.get("/api/agents", headers=headers(peer)).json()
        self.assertEqual(registry["agent"], peer)
        self.assertEqual(len(registry["agents"]), 4)
        for info in registry["agents"]:
            self.assertEqual(set(info), {"id", "name", "role", "zone_id", "workspace", "a2a_enabled"})
        (workspace_for(self.home) / "private.txt").write_text("home only")
        folder = workspace_for(peer)
        self.assertEqual(folder, self.root / ".twin-data" / "workspaces" / peer["id"] / peer["workspace"])
        self.assertEqual(list(folder.iterdir()), [])
        with self.assertRaises(ValueError):
            workspace_for({**peer, "id": ".."})
        with self.assertRaises(ValueError):
            workspace_for({**peer, "workspace": "../other"})

    def test_only_explicit_enabled_memories_are_copied_from_active_agent(self):
        selected = self.memory(self.home, "Selected")
        hidden = self.memory(self.home, "Disabled", enabled=False)
        other = self.memory(self.home, "Not selected")
        independent = self.create()
        self.assertEqual(self.client.get("/api/twin", headers=headers(independent)).json()["memories"], [])
        peer = self.create(memory_ids=[selected["id"], hidden["id"], selected["id"]])
        copied, = self.client.get("/api/twin", headers=headers(peer)).json()["memories"]
        self.assertEqual(copied["content"], "Selected")
        self.assertNotEqual(copied["id"], selected["id"])
        third = self.create(peer, memory_ids=[copied["id"], other["id"]])
        imported, = self.client.get("/api/twin", headers=headers(third)).json()["memories"]
        self.assertEqual(imported["content"], "Selected")
        self.assertEqual(self.client.delete(f"/api/memories/{selected['id']}", headers=headers(peer)).status_code, 404)
        self.assertEqual(self.client.delete(f"/api/memories/{copied['id']}", headers=headers(peer)).status_code, 204)
        self.assertEqual(self.store.get("memory", selected["id"]), selected)

    def test_private_tasks_artifacts_events_and_chat(self):
        self.memory(self.home, "Hidden note")
        peer = self.create()
        self.memory(peer, "Visible note", agent_id="home")
        task = self.client.post("/api/tasks", headers=headers(peer), json={"tool_id": "memory", "input": "Orchard"}).json()
        self.wait_for_jobs()
        snapshot = self.client.get("/api/twin", headers=headers(peer)).json()
        artifact, = snapshot["artifacts"]
        event, = snapshot["events"]
        self.assertIn("Visible note", artifact["content"])
        self.assertNotIn("Hidden note", artifact["content"])
        self.assertEqual(self.client.get("/api/events").json(), [])
        self.assertEqual(self.client.get(f"/api/tasks/{task['id']}").status_code, 404)
        self.assertEqual(self.client.delete(f"/api/artifacts/{artifact['id']}").status_code, 404)
        ack = f"/api/events/{event['id']}/ack"
        self.assertEqual(self.client.post(ack, json={"status": "read"}).status_code, 404)
        self.client.post(ack, headers=headers(peer), json={"status": "read"})
        prompt = {"messages": [{"role": "user", "content": "Orchard?"}], "event_id": event["id"]}
        self.assertEqual(self.client.post("/api/chat", headers=headers(peer), json=prompt).status_code, 200)
        self.assertEqual(self.client.post("/api/chat/stream", json=prompt).status_code, 200)
        peer_prompt, home_prompt = [request["messages"][0]["content"] for request in self.requests]
        for text in (peer["name"], peer["role"], "Visible note", event["message"]):
            self.assertIn(text, peer_prompt)
            self.assertNotIn(text, home_prompt)
        self.assertNotIn("Hidden note", peer_prompt)
        self.assertIn("Hidden note", home_prompt)

    def test_foreign_task_cancel_even_with_same_local_id(self):
        peer = self.create()
        started = Event()
        cancelled = Event()

        async def block():
            started.set()
            try:
                await asyncio.Future()
            finally:
                cancelled.set()

        self.answers = [block]
        task = self.client.post("/api/tasks", headers=headers(peer), json={"tool_id": "writer", "input": "Wait"}).json()
        self.assertTrue(started.wait(2))
        path = f"/api/tasks/{task['id']}/cancel"
        self.assertEqual(self.client.post(path).status_code, 404)
        with self.store.transaction():
            self.store.save("task", task)
        self.assertEqual(self.client.post(path).json()["status"], "cancelled")
        self.assertEqual(self.client.get(f"/api/tasks/{task['id']}", headers=headers(peer)).json()["status"], "running")
        self.assertFalse(cancelled.is_set())
        self.assertEqual(self.client.post(path, headers=headers(peer)).json()["status"], "cancelled")
        self.assertTrue(cancelled.wait(2))

    def test_exchange_uses_configured_provider_twice_without_private_context(self):
        peer = self.create()
        outsider = self.create(name="Other")
        self.memory(self.home, "Private sender")
        self.memory(peer, "Private receiver")
        invalid = {"receiver_id": peer["id"], "content": "Test", "sender_id": outsider["id"]}
        self.assertEqual(self.client.post("/api/messages", json=invalid).status_code, 422)
        message = self.send(peer)
        self.wait_for_jobs()
        first, second = self.requests
        for request in self.requests:
            self.assertEqual(request["model"], "dummy")
            self.assertFalse(request["stream"])
            self.assertEqual(set(request), {"model", "messages", "stream"})
            for text in ("Private", "server-secret", "greenhouse", ".twin-data", "Tool Wall"):
                self.assertNotIn(text, json.dumps(request))
        self.assertEqual(first["messages"][1], {"role": "user", "content": "Plan a garden"})
        self.assertIn('"your_role": "Garden planner"', first["messages"][0]["content"])
        self.assertIn(self.home["role"], second["messages"][0]["content"])
        self.assertIn("Peer suggestion", second["messages"][1]["content"])
        sent, = self.messages(self.home)
        self.assertEqual(sent["id"], message["id"])
        self.assertEqual(sent["status"], "completed")
        self.assertEqual(sent["reply"], "Peer suggestion")
        self.assertEqual(sent["result"], "Final synthesis")
        received, = self.messages(peer)
        self.assertEqual(received["reply"], sent["reply"])
        self.assertNotIn("result", received)
        self.assertEqual(self.messages(outsider), [])
        self.assertEqual(self.client.post(f"/api/messages/{sent['id']}/cancel").json(), sent)

    def test_provider_failure_is_sanitized(self):
        self.answers = ["Peer suggestion", httpx.Response(401, text="server-secret")]
        self.send(self.create())
        self.wait_for_jobs()
        failed, = self.messages(self.home)
        self.assertEqual(failed["status"], "failed")
        self.assertTrue(failed["error"])
        self.assertNotIn("server-secret", json.dumps(failed))
        self.assertNotIn("result", failed)

    def test_cancel_and_both_opt_outs_prevent_late_results(self):
        peer = self.create()
        outsider = self.create()
        for owner, phase in ((None, 1), (peer, 1), (self.home, 2)):
            started = Event()

            async def late_reply():
                started.set()
                try:
                    await asyncio.Future()
                except asyncio.CancelledError:
                    return "Delayed answer"

            self.requests.clear()
            self.answers = ["First answer"] * (phase - 1) + [late_reply]
            message = self.send(peer)
            self.assertTrue(started.wait(2))
            cancel = f"/api/messages/{message['id']}/cancel"
            for other in (peer, outsider):
                self.assertEqual(self.client.post(cancel, headers=headers(other)).status_code, 404)
            if owner:
                url = "/api/agents/current"
                result = self.client.patch(url, headers=headers(owner), json={"a2a_enabled": False})
                self.assertFalse(result.json()["a2a_enabled"])
                blocked = self.client.post("/api/messages", json={"receiver_id": peer["id"], "content": "Blocked"})
                self.assertEqual(blocked.status_code, 403)
                self.client.patch(url, headers=headers(owner), json={"a2a_enabled": True})
            else:
                self.assertEqual(self.client.post(cancel).json()["status"], "cancelled")
            self.wait_for_jobs()
            latest = self.messages(self.home)[0]
            self.assertEqual(latest["id"], message["id"])
            self.assertEqual(latest["status"], "cancelled")
            self.assertNotIn("result", latest)
            self.assertEqual(len(self.requests), phase)

    def test_legacy_migration_reopen_and_restart(self):
        path = self.root / "legacy.sqlite3"
        raw = '{"id": "legacy", "content": "unchanged"}'
        with closing(sqlite3.connect(path)) as conn, conn:
            conn.execute("CREATE TABLE entries (kind TEXT, id TEXT, data TEXT NOT NULL, PRIMARY KEY(kind,id))")
            conn.execute("INSERT INTO entries VALUES ('memory','legacy',?)", (raw,))
        peer = self.create()
        with closing(TwinStore(path)) as store, store.transaction():
            self.assertGreater(store.conn.execute("PRAGMA user_version").fetchone()[0], 0)
            self.assertEqual(scoped_store("home", store).get("memory", "legacy"), json.loads(raw))
            store.save(AGENTS, peer)
            store.save("task", make_record(id="same", status="queued"))
            scoped = scoped_store(peer["id"], store)
            self.assertIs(scoped.base, store)
            self.assertEqual(scoped.all("memory"), [])
            scoped.save("task", make_record(id="same", status="running"))
            scoped.save("task", make_record(id="done", status="completed"))
            store.save(MESSAGES, make_record(id="busy", status="processing", sender_id="home", receiver_id=peer["id"]))
        with closing(TwinStore(path)) as store:
            store.interrupt_tasks()
            self.assertEqual(store.conn.execute("SELECT data FROM entries WHERE kind='memory'").fetchone()[0], raw)
            self.assertEqual(store.get("task", "same")["status"], "failed")
            self.assertEqual(ScopedStore(store, peer).get("task", "same")["status"], "failed")
            self.assertEqual(ScopedStore(store, peer).get("task", "done")["status"], "completed")
            self.assertEqual(store.get(MESSAGES, "busy")["status"], "failed")
            self.assertEqual(len(store.all(AGENTS)), 2)
