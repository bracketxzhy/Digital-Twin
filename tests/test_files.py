import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi import HTTPException

from backend.app import files


class FileTests(unittest.TestCase):
    def setUp(self):
        self.temp = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        self.project = self.temp / "installation"
        self.workspace = self.project / ".twin-data" / "workspaces" / "home" / "default"
        self.workspace.mkdir(parents=True)
        self.enterContext(patch.object(files, "PROJECT_ROOT", self.project))
        self.scope = self.temp / "selected" / "notes"
        self.scope.mkdir(parents=True)
        self.folder = json.loads(json.dumps(files.register_folder(str(self.scope))))
        self.note = self.scope / "Notes.md"
        self.note.write_bytes(b"original")

    def denied(self, fn, *args, **kwargs):
        with self.assertRaises(HTTPException) as exc:
            fn(*args, **kwargs)
        self.assertNotIn(str(self.temp), exc.exception.detail)
        return exc.exception.status_code

    def run_file(self, operation, name="Notes.md", **kwargs):
        return files.execute_file(self.folder, ["read", "create", "modify"], operation, name, **kwargs)

    def test_registration(self):
        self.assertEqual(self.folder["path"], str(self.scope))
        for bad in ("", ".", "relative", self.temp.anchor, str(self.temp / "absent"),
                    str(self.note), str(self.project), str(self.workspace), str(self.scope / ".."),
                    str(self.scope) + "\0", "//host/share", r"\\?\C:\folder", r"\\.\C:\folder"):
            with self.subTest(path=bad):
                self.denied(files.register_folder, bad)

    def test_folder_identity_required_and_rechecked(self):
        self.denied(files.inspect_file, {"path": str(self.scope)}, self.note.name)
        self.scope.rename(self.temp / "previous")
        self.scope.mkdir()
        self.assertEqual(self.denied(self.run_file, "create"), 409)
        self.assertFalse(self.note.exists())

    def test_grants_and_unknown_operation(self):
        rev = files.inspect_file(self.folder, self.note.name)["revision"]
        for op, grants in (("read", ["modify"]), ("search", ["search"]), ("copy", ["copy"]),
                           ("create", ["read"]), ("modify", ["modify"]), ("modify", ["read"]),
                           ("delete", ["delete"]), ("read", "read")):
            with self.subTest(op=op, grants=grants):
                self.assertEqual(self.denied(files.execute_file, self.folder, grants, op,
                                             self.note.name, revision=rev, workspace=self.workspace), 403)
        self.assertEqual(self.note.read_bytes(), b"original")
        self.assertFalse(list(self.workspace.iterdir()))

    def test_create_read_modify(self):
        name, content = "Meeting 3.TXT", "café\r\n漢字\n"
        created = files.execute_file(self.folder, ["create"], "create", name, content)
        self.assertEqual(created["content"], content)
        self.assertEqual(self.run_file("read", name), created)
        self.assertEqual(self.denied(self.run_file, "create", name), 409)
        self.assertEqual((self.scope / name).read_bytes(), content.encode())
        updated = self.run_file("modify", name, revision=created["revision"], content="new")
        self.assertEqual(updated, files.inspect_file(self.folder, name))
        self.assertEqual(updated["content"], "new")
        self.assertNotEqual(updated["revision"], created["revision"])
        self.assertEqual(self.denied(self.run_file, "modify", name, revision=created["revision"]), 409)
        self.assertEqual(self.denied(self.run_file, "modify", name), 409)
        self.assertEqual((self.scope / name).read_bytes(), b"new")

    def test_revision_binds_identity_and_bytes(self):
        rev = files.inspect_file(self.folder, self.note.name)["revision"]
        before = self.note.stat().st_mtime_ns
        self.note.write_bytes(b"modified")
        os.utime(self.note, ns=(before, before))
        self.assertEqual(self.denied(self.run_file, "modify", revision=rev), 409)
        self.note.rename(self.scope / "other.md")
        self.note.write_bytes(b"original")
        os.utime(self.note, ns=(before, before))
        self.assertEqual(self.denied(self.run_file, "modify", revision=rev), 409)
        self.assertEqual(self.note.read_bytes(), b"original")

    def test_reject_names_and_content_before_creation(self):
        for name in ("", "../escape.txt", r"sub\escape.txt", str(self.note), "file.txt:more.txt",
                     "con.txt", "LPT1.log.md", "x.exe", "secret.txt", ".env.md", "api_key.txt",
                     "credentials.txt", "id_rsa.md", "tokens.md", "hidden.txt.", "x\x00.md"):
            with self.subTest(name=name):
                self.denied(self.run_file, "create", name, content="test")
        for data in ("a\x00b", "\ud800", "é" * (files.MAX_BYTES // 2 + 1)):
            self.denied(self.run_file, "create", "bad.txt", content=data)
        self.assertEqual(list(self.scope.iterdir()), [self.note])

    def test_search_only_valid_direct_files(self):
        (self.scope / "note-a.txt").write_bytes(b"valid")
        for name, data in (("wrong.md", b"\xff"), ("binary.md", b"x\x00"), ("large.txt", b"x" * (files.MAX_BYTES + 1)),
                           (".hidden.txt", b"x"), ("passwords.md", b"x"), ("bad.csv", b"x")):
            (self.scope / name).write_bytes(data)
            self.denied(files.inspect_file, self.folder, name)
        sub = self.scope / "sub.txt"
        sub.mkdir()
        (sub / "nested.md").write_text("test")
        self.assertEqual(self.run_file("search", "")["content"], "note-a.txt\nNotes.md")
        self.assertEqual(self.run_file("search", "NOTE-A")["content"], "note-a.txt")
        self.assertEqual(self.run_file("search", "original")["content"], "")
        self.denied(self.run_file, "search", "../")
        for limit in ("MAX_SCAN", "MAX_RESULTS"):
            with patch.object(files, limit, 1):
                self.assertLessEqual(len(self.run_file("search", "")["content"].splitlines()), 1)

    def test_copy_unique_and_only_into_agent_workspace(self):
        for dest in (None, self.temp, self.scope, self.workspace.parent, self.workspace / "nested"):
            self.denied(self.run_file, "copy", workspace=dest)
        copies = [files.execute_file(self.folder, ["read"], "copy", self.note.name, workspace=self.workspace)
                  for _ in range(2)]
        self.assertNotEqual(copies[0]["saved_path"], copies[1]["saved_path"])
        for result in copies:
            target = Path(result["saved_path"])
            self.assertEqual(target.parent, self.workspace)
            self.assertEqual(target.read_bytes(), self.note.read_bytes())
            self.assertEqual(result["content"], "original")

    def test_copy_revision_and_workspace_label(self):
        revision = self.run_file("read")["revision"]
        self.note.write_bytes(b"updated")
        self.assertEqual(self.denied(self.run_file, "copy", workspace=self.workspace, revision=revision), 409)
        self.assertFalse(list(self.workspace.iterdir()))
        base = self.workspace.parent.parent
        for bad in (base / "agent-1" / "default", self.workspace.with_name("bad.label"),
                    self.workspace.with_name("x" * 41)):
            bad.mkdir(parents=True)
            self.denied(self.run_file, "copy", workspace=bad)
        agent = base / ("a" * 32) / "Project Notes"
        agent.mkdir(parents=True)
        current = self.run_file("read")["revision"]
        result = self.run_file("copy", workspace=agent, revision=current)
        self.assertEqual(Path(result["saved_path"]).parent, agent)
        self.assertEqual(result["content"], "updated")

    def test_hardlink_files_rejected(self):
        rev = self.run_file("read")["revision"]
        alias = self.temp / "alias.txt"
        os.link(self.note, alias)
        self.denied(self.run_file, "modify", revision=rev, content="changed")
        self.denied(self.run_file, "read")
        self.denied(self.run_file, "copy", workspace=self.workspace)
        self.assertEqual(self.run_file("search", "")["content"], "")
        self.assertEqual(alias.read_bytes(), b"original")

    @staticmethod
    def link_dir(real, alias):
        if os.name == "nt":
            import _winapi
            _winapi.CreateJunction(str(real), str(alias))
        else:
            alias.symlink_to(real, target_is_directory=True)

    def test_linked_ancestor_and_workspace_rejected(self):
        real = self.temp / "moved"
        self.scope.parent.rename(real)
        self.link_dir(real, self.scope.parent)
        self.denied(files.register_folder, str(self.scope))
        self.denied(self.run_file, "create", "new.txt")
        self.assertFalse((real / self.scope.name / "new.txt").exists())
        self.folder = files.register_folder(str(real / self.scope.name))
        dest = self.workspace.with_name("redirect")
        self.link_dir(self.workspace, dest)
        self.denied(self.run_file, "copy", workspace=dest)
        self.assertFalse(list(self.workspace.iterdir()))

    @unittest.skipUnless(os.name == "nt", "Windows handle sharing")
    def test_windows_pins_ancestors_during_creation(self):
        opener = files._windows_fd

        def during_open(path, mode):
            if mode == "create":
                for folder in (self.scope, self.scope.parent):
                    with self.assertRaises(PermissionError):
                        folder.rename(self.temp / "moved")
            return opener(path, mode)

        with patch.object(files, "_windows_fd", side_effect=during_open):
            self.run_file("create", "safe.txt", content="ok")
        self.assertEqual((self.scope / "safe.txt").read_bytes(), b"ok")

    @unittest.skipUnless(os.name == "nt", "Windows attributes")
    def test_hidden_attribute(self):
        import ctypes
        self.assertTrue(ctypes.windll.kernel32.SetFileAttributesW(str(self.note), 2))
        self.denied(self.run_file, "read")
        self.assertEqual(self.run_file("search", "")["content"], "")

    @unittest.skipIf(os.name == "nt", "POSIX file types")
    def test_fifo_and_symlink(self):
        os.mkfifo(self.scope / "pipe.txt")
        (self.scope / "link.txt").symlink_to(self.note)
        for name in ("pipe.txt", "link.txt"):
            self.denied(self.run_file, "read", name)
            self.denied(self.run_file, "create", name)
        self.assertEqual(self.run_file("search", "")["content"], self.note.name)
