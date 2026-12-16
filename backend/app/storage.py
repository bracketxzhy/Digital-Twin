import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path
from threading import RLock
from uuid import uuid4

from backend.app.config import PROJECT_ROOT


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


def make_record(**fields) -> dict:
    stamp = now()
    return {"id": uuid4().hex, "created_at": stamp, "updated_at": stamp, **fields}


# Global kinds and agent prefixes are reserved; ordinary home keys never change.
AGENTS = ":agents"
MESSAGES = ":messages"


def scoped_kind(agent_id: str, kind: str) -> str:
    if ":" in kind:
        raise ValueError("Reserved store kind")
    return kind if agent_id == "home" else f":agent:{agent_id}:{kind}"


class TwinStore:
    def __init__(self, path: Path | str):
        self.conn = sqlite3.connect(path, timeout=8, check_same_thread=False)
        self.lock = RLock()
        with self.transaction():
            self.conn.execute("BEGIN IMMEDIATE")
            version = self.conn.execute("PRAGMA user_version").fetchone()[0]
            if version < 1:
                self.conn.execute("CREATE TABLE IF NOT EXISTS entries (kind TEXT, id TEXT, data TEXT NOT NULL, PRIMARY KEY(kind,id))")
                if not self.get(AGENTS, "home"):
                    self.save(AGENTS, {
                        "id": "home", "name": "Home", "role": "Personal digital twin",
                        "zone_id": "home", "workspace": "default", "a2a_enabled": True,
                    })
                self.conn.execute("PRAGMA user_version = 1")

    @contextmanager
    def transaction(self):
        with self.lock, self.conn:
            yield

    def close(self) -> None:
        with self.lock:
            self.conn.close()

    def get(self, kind: str, key: str) -> dict | None:
        with self.lock:
            row = self.conn.execute("SELECT data FROM entries WHERE kind=? AND id=?", (kind, key)).fetchone()
        return json.loads(row[0]) if row else None

    def all(self, kind: str) -> list[dict]:
        with self.lock:
            rows = self.conn.execute("SELECT data FROM entries WHERE kind=? ORDER BY rowid DESC", (kind,)).fetchall()
        return [json.loads(row[0]) for row in rows]

    def save(self, kind: str, record: dict) -> dict:
        with self.lock:
            self.conn.execute(
                "INSERT INTO entries (kind,id,data) VALUES (?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data",
                (kind, record["id"], json.dumps(record, ensure_ascii=False)),
            )
        return record

    def delete(self, kind: str, key: str) -> bool:
        with self.transaction():
            cursor = self.conn.execute("DELETE FROM entries WHERE kind=? AND id=?", (kind, key))
            return cursor.rowcount == 1

    def interrupt_tasks(self) -> None:
        with self.transaction():
            for agent in self.all(AGENTS):
                kind = scoped_kind(agent["id"], "task")
                for task in self.all(kind):
                    if task["status"] in {"queued", "running"}:
                        self.save(kind, {**task, "status": "failed", "updated_at": now(),
                                         "error": "The local server restarted before the task finished."})
            for message in self.all(MESSAGES):
                if message["status"] in {"pending", "processing"}:
                    self.save(MESSAGES, {**message, "status": "failed", "updated_at": now(),
                                         "error": "The local server restarted before the exchange finished."})


@lru_cache
def get_store() -> TwinStore:
    return TwinStore(PROJECT_ROOT / ".twin.sqlite3")
