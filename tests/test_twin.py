import asyncio
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient

from backend.app.ai import stream_completion
from backend.app.config import Settings, get_settings
from backend.app.main import app
from backend.app.storage import TwinStore, get_store
from backend.app.tools import pending_events


class TwinTests(unittest.TestCase):
    def setUp(self):
        self.settings = Settings(_env_file=None, ai_provider="openai-compatible", ai_base_url="https://example.com", ai_model="test", ai_api_key="server-only")
        self.store = TwinStore(":memory:")
        self.addCleanup(self.store.close)
        app.dependency_overrides[get_store] = lambda: self.store
        app.dependency_overrides[get_settings] = lambda: self.settings
        self.addCleanup(app.dependency_overrides.clear)
        self.client = self.enterContext(TestClient(app))

    def memory(self, **fields):
        return self.client.post("/api/memories", json={
            "title": "Cabin boards", "category": "Projects", "content": "Our cabin needs oak boards", **fields,
        }).json()

    def test_memory_management(self):
        entry = self.memory()
        self.assertEqual(self.client.get("/api/twin").json()["memories"], [entry])
        updated = self.client.put(f"/api/memories/{entry['id']}", json={
            "title": entry["title"], "content": "Need pine instead", "category": "Projects", "enabled": False, "important": True,
        }).json()
        self.assertFalse(updated["enabled"])
        self.assertTrue(updated["important"])
        self.assertEqual(updated["created_at"], entry["created_at"])
        self.assertEqual(self.client.delete(f"/api/memories/{entry['id']}").status_code, 204)
        self.assertEqual(self.client.get("/api/twin").json()["memories"], [])

    def test_real_local_task_saves_artifact_and_emits_once(self):
        self.memory()
        self.memory(title="Secret cabin", enabled=False)
        task = self.client.post("/api/tasks", json={"tool_id": "memory", "input": "cabin"}).json()
        self.assertEqual(task["status"], "queued")
        final = self.client.get(f"/api/tasks/{task['id']}").json()
        self.assertEqual(final["status"], "completed")
        artifact = self.client.get("/api/twin").json()["artifacts"][0]
        self.assertEqual(artifact["id"], final["artifact_id"])
        self.assertIn("oak boards", artifact["content"])
        self.assertNotIn("Secret cabin", artifact["content"])
        edited = self.client.put(f"/api/artifacts/{artifact['id']}", json={"title": "Edited", "content": "Updated result"}).json()
        self.assertEqual(edited["content"], "Updated result")
        event, = self.client.get("/api/events").json()
        self.assertFalse(event["mock"])
        self.assertEqual(event["related_task_id"], task["id"])
        self.client.post(f"/api/events/{event['id']}/ack", json={"status": "read"})
        self.assertEqual(self.client.get("/api/events").json(), [])
        self.assertEqual(self.client.delete(f"/api/artifacts/{artifact['id']}").status_code, 204)

    def test_task_cancel_does_not_save_result(self):
        async def wait(*_):
            await asyncio.sleep(100)

        with patch("backend.app.tools.complete", wait):
            task = self.client.post("/api/tasks", json={"tool_id": "writer", "input": "Write a greeting"}).json()
            cancelled = self.client.post(f"/api/tasks/{task['id']}/cancel").json()
        self.assertEqual(cancelled["status"], "cancelled")
        self.assertEqual(self.client.get("/api/twin").json()["artifacts"], [])
        self.assertEqual(self.client.get("/api/events").json(), [])

    def test_demo_event_deduplication_and_scheduled_reminder(self):
        event = self.client.post("/api/events/demo").json()
        self.assertTrue(event["mock"])
        self.assertEqual(event, self.client.post("/api/events/demo").json())
        self.client.post(f"/api/events/{event['id']}/ack", json={"status": "dismissed"})
        reminder = self.client.post("/api/reminders", json={"message": "Water the plants", "minutes": 15}).json()
        self.assertEqual(self.client.get("/api/events").json(), [])
        self.assertFalse(reminder["mock"])
        self.assertEqual(reminder["type"], "reminder")
        with patch("backend.app.tools.now", return_value="2099-01-01T00:00:00+00:00"):
            self.assertEqual(pending_events(self.store), [reminder])

    def test_ndjson_and_included_memory_metadata(self):
        included = self.memory()
        self.memory(title="Hidden cabin", enabled=False)
        seen = []

        async def fake(settings, messages):
            seen.extend(messages)
            yield True
            yield "You need "
            yield "oak."

        with patch("backend.app.main.stream_completion", fake):
            response = self.client.post("/api/chat/stream", json={"messages": [{"role": "user", "content": "Cabin plans?"}]})
        self.assertEqual(response.status_code, 200)
        self.assertIn("application/x-ndjson", response.headers["content-type"])
        self.assertIn("oak boards", seen[0]["content"])
        self.assertNotIn("Hidden cabin", seen[0]["content"])
        frames = [json.loads(line) for line in response.text.splitlines()]
        self.assertEqual([frame["type"] for frame in frames], ["meta", "delta", "delta", "done"])
        self.assertEqual(frames[0]["memories"], [{"id": included["id"], "title": included["title"]}])

    def test_only_opened_events_are_included_in_chat_context(self):
        event = self.client.post("/api/events/demo").json()
        seen = []

        async def fake(settings, messages):
            seen.append(messages[0]["content"])
            yield True
            yield "OK"

        prompt = {"messages": [{"role": "user", "content": "What did you want to tell me?"}], "event_id": event["id"]}
        with patch("backend.app.main.stream_completion", fake):
            self.assertEqual(self.client.post("/api/chat/stream", json=prompt).status_code, 200)
            self.client.post(f"/api/events/{event['id']}/ack", json={"status": "read"})
            self.assertEqual(self.client.post("/api/chat/stream", json=prompt).status_code, 200)
        self.assertNotIn(event["message"], seen[0])
        self.assertIn(event["message"], seen[1])

    def test_cross_site_writes_rejected(self):
        result = self.client.post("/api/events/demo", headers={"Origin": "https://untrusted.example"})
        self.assertEqual(result.status_code, 403)
        self.assertEqual(self.client.get("/api/events").json(), [])

    def test_store_survives_reopen(self):
        with tempfile.TemporaryDirectory() as directory:
            database = Path(directory) / "test.sqlite3"
            disk = TwinStore(database)
            with disk.transaction():
                disk.save("event", {"id": "seen", "status": "read"})
            disk.close()
            reopened = TwinStore(database)
            try:
                self.assertEqual(reopened.get("event", "seen")["status"], "read")
            finally:
                reopened.close()


class ProviderStreamingTests(unittest.IsolatedAsyncioTestCase):
    async def test_provider_sse_and_non_stream_fallback(self):
        config = Settings(_env_file=None, ai_provider="openai", ai_base_url="https://example.com/v1", ai_model="test", ai_api_key="server-only")
        messages = [{"role": "user", "content": "Hi"}]
        attempts = []

        def exact_stream(request):
            attempts.append(json.loads(request.content)["stream"])
            return httpx.Response(200, text='data: {"choices":[{"delta":{"content":"hello"},"finish_reason":null}]}\n\ndata: [DONE]\n', headers={"content-type": "text/event-stream"})

        def fallback(request):
            streaming = json.loads(request.content)["stream"]
            attempts.append(streaming)
            if streaming:
                return httpx.Response(422, json={"error": "server-only"})
            return httpx.Response(200, json={"choices": [{"message": {"content": "hello"}}]})

        real_client = httpx.AsyncClient
        for handler, expected in ((exact_stream, [True, "hello"]), (fallback, [False, "hello"])):
            transport = httpx.MockTransport(handler)
            with patch("backend.app.ai.httpx.AsyncClient", side_effect=lambda **kwargs: real_client(transport=transport, **kwargs)):
                self.assertEqual([piece async for piece in stream_completion(config, messages)], expected)
        self.assertEqual(attempts, [True, True, False])
