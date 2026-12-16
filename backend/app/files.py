"""Local file engine. Folder records and workspace paths come from the server."""

import hashlib
import os
import re
import secrets
import stat
from contextlib import ExitStack, contextmanager
from itertools import islice
from pathlib import Path

from fastapi import HTTPException

if os.name == "nt":
    import _winapi
    import ctypes
    import msvcrt
else:
    import fcntl

PROJECT_ROOT = Path(__file__).resolve().parents[2]
MAX_BYTES = 64 * 1024
MAX_SCAN = 256
MAX_RESULTS = 40
_REQUIRED = {"read": {"read"}, "search": {"read"}, "copy": {"read"},
             "create": {"create"}, "modify": {"read", "modify"}}
_DEVICE = re.compile(r"(?:con|prn|aux|nul|conin\$|conout\$|(?:com|lpt)[0-9¹²³])", re.I)
_SENSITIVE = re.compile(r"secret|password|passwd|credential|token|private[ _.-]?key|api[ _.-]?key|id_(?:rsa|ed25519)|(?:^|[ ._-])(?:env|keys?|auth)(?:[ ._-]|$)", re.I)
_UNSAFE = stat.FILE_ATTRIBUTE_REPARSE_POINT | stat.FILE_ATTRIBUTE_DEVICE | stat.FILE_ATTRIBUTE_OFFLINE
_HIDDEN = stat.FILE_ATTRIBUTE_HIDDEN | stat.FILE_ATTRIBUTE_SYSTEM


@contextmanager
def _errors():
    try:
        yield
    except FileExistsError:
        raise HTTPException(409, "The file already exists.") from None
    except FileNotFoundError:
        raise HTTPException(404, "File or folder not found.") from None
    except (OSError, ValueError, OverflowError, TypeError):
        raise HTTPException(400, "Cannot safely access this file or folder.") from None


def _component(name):
    return (name and name == name.strip() and not name.endswith(".")
            and not re.search(r'[\x00-\x1f<>:"/\\|?*]', name)
            and not _DEVICE.fullmatch(name.partition(".")[0].rstrip()))


def _eligible(name):
    return (isinstance(name, str) and re.fullmatch(r"[\w][\w .()-]{0,114}\.(txt|md)", name, re.I)
            and _component(name) and ".." not in name and not _SENSITIVE.search(name))


def _folder_path(raw, workspace):
    if not isinstance(raw, str) or not raw or raw.startswith(("//", "\\")) or "\x00" in raw:
        raise HTTPException(400, "Select an absolute local folder.")
    path = Path(raw)
    parts = path.parts[1:]
    if not path.is_absolute() or not parts or not all(map(_component, parts)):
        raise HTTPException(400, "Select an absolute local folder below the disk root.")
    if os.name == "nt":
        if not re.fullmatch("[a-zA-Z]:", path.drive) or ctypes.windll.kernel32.GetDriveTypeW(path.anchor) != 3:
            raise HTTPException(400, "Select a local fixed drive.")
    elif "\\" in raw or parts[0] in {"dev", "proc", "sys", "etc", "boot", "run"}:
        raise HTTPException(403, "Protected folder.")
    if workspace:
        # Mirror agents.workspace_for without importing the router or its dependencies.
        if (path.parent.parent != PROJECT_ROOT / ".twin-data" / "workspaces"
                or not re.fullmatch(r"home|[0-9a-f]{32}", path.parent.name)
                or not re.fullmatch(r"[\w-][\w -]{0,39}", path.name)):
            raise HTTPException(403, "Invalid agent workspace.")
    elif path.is_relative_to(PROJECT_ROOT) or any(p.startswith(".") for p in parts):
        raise HTTPException(403, "Protected folder.")
    return path


def _windows_fd(path, mode):
    # OPEN_REPARSE_POINT on every component; no FILE_SHARE_DELETE or WRITE.
    # LIST_DIRECTORY also makes sharing checks apply to directory handles.
    directory = mode == "dir"
    access = 0x81 if directory else (0x80000000 if mode == "read" else 0xC0000000)
    flags = 0x00200000 | (0x02000000 if directory else 0)  # BACKUP_SEMANTICS
    handle = _winapi.CreateFile(str(path), access, int(directory or mode == "read"),
                                0, 1 if mode == "create" else 3, flags, 0)
    try:
        # Reject redirected drives and alternate (including DOS short) names.
        buf = ctypes.create_unicode_buffer(32768)
        length = ctypes.windll.kernel32.GetFinalPathNameByHandleW(ctypes.c_void_p(handle), buf, len(buf), 0)
        if not 0 < length < len(buf) or buf.value.lower() != ("\\\\?\\" + str(path)).lower():
            raise HTTPException(403, "Alternate paths are not allowed.")
        return msvcrt.open_osfhandle(handle, os.O_BINARY | (os.O_RDONLY if directory or mode == "read" else os.O_RDWR))
    except BaseException:
        _winapi.CloseHandle(handle)
        raise


def _identity(info):
    if not info.st_ino:
        raise HTTPException(403, "File identity unavailable.")
    return f"{info.st_dev}:{info.st_ino}"


@contextmanager
def _directory(raw, *, workspace=False):
    path = _folder_path(raw, workspace)
    with ExitStack() as stack:
        parent = None
        for part in (*reversed(path.parents), path):
            if os.name == "nt":
                fd = _windows_fd(part, "dir")
            else:
                fd = os.open(part.name if parent is not None else part.anchor,
                             os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=parent)
            stack.callback(os.close, fd)
            info = os.fstat(fd)
            attrs = getattr(info, "st_file_attributes", 0)
            if (not stat.S_ISDIR(info.st_mode) or attrs & _UNSAFE
                    or (not workspace and part == path and attrs & _HIDDEN)):
                raise HTTPException(403, "Unsafe folder.")
            parent = fd
        yield path, fd, _identity(info)


def register_folder(path: str) -> dict:
    with _errors(), _directory(path) as (canonical, _, identity):
        return {"path": str(canonical), "identity": identity}


@contextmanager
def _registered(folder):
    if not isinstance(folder, dict):
        raise HTTPException(400, "Invalid folder record.")
    with _directory(folder.get("path")) as scope:
        if scope[2] != folder.get("identity"):
            raise HTTPException(409, "The folder changed. Select it again.")
        yield scope


def _check_file(info):
    if (not stat.S_ISREG(info.st_mode) or info.st_nlink != 1
            or getattr(info, "st_file_attributes", 0) & (_UNSAFE | _HIDDEN)):
        raise HTTPException(403, "Only ordinary, unlinked text files are allowed.")
    if info.st_size > MAX_BYTES:
        raise HTTPException(413, "Text files must not exceed 64 KiB.")


@contextmanager
def _file(scope, name, mode):
    path, parent, _ = scope
    if os.name == "nt":
        fd = _windows_fd(path / name, mode)
    else:
        flags = os.O_RDONLY if mode == "read" else os.O_RDWR
        if mode == "create":
            flags |= os.O_CREAT | os.O_EXCL
        else:
            _check_file(os.stat(name, dir_fd=parent, follow_symlinks=False))
        fd = os.open(name, flags | os.O_NOFOLLOW | os.O_NONBLOCK | os.O_NOCTTY, 0o600, dir_fd=parent)
    with os.fdopen(fd, "rb" if mode == "read" else "r+b", buffering=0) as stream:
        _check_file(os.fstat(fd))
        if os.name != "nt" and mode == "modify":
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield stream


def _text(data):
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Text files must not exceed 64 KiB.")
    text = data.decode("utf-8")
    if re.search(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", text):
        raise HTTPException(400, "Only UTF-8 text is allowed.")
    return text


def _snapshot(stream):
    info = os.fstat(stream.fileno())
    _check_file(info)
    stream.seek(0)
    data = stream.read(MAX_BYTES + 1)
    text = _text(data)
    after = os.fstat(stream.fileno())
    _check_file(after)
    if len(data) != info.st_size or after.st_mtime_ns != info.st_mtime_ns or len(data) != after.st_size:
        raise HTTPException(409, "The file changed during access.")
    prefix = f"{_identity(info)}:{info.st_mtime_ns}:".encode()
    return {"content": text, "revision": hashlib.sha256(prefix + data).hexdigest()}


def _read(scope, name):
    if not _eligible(name):
        raise HTTPException(400, "Choose a direct .md or .txt filename.")
    with _file(scope, name, "read") as stream:
        return _snapshot(stream)


def inspect_file(folder: dict, filename: str) -> dict:
    with _errors(), _registered(folder) as scope:
        return _read(scope, filename)


def _write(stream, data):
    stream.seek(0)
    if stream.write(data) != len(data):
        raise OSError("Incomplete write")
    stream.truncate(len(data))
    os.fsync(stream.fileno())
    return _snapshot(stream)


def _modify(scope, name, data, revision):
    with _file(scope, name, "modify") as current:
        if _snapshot(current)["revision"] != revision:
            raise HTTPException(409, "The file changed. Review it again.")
        if os.name == "nt":
            # Keep the exclusive handle: closing for os.replace would lose the
            # revision check and could also replace the user's original ACL.
            return _write(current, data)
        parent = scope[1]
        temp = ".twin-" + secrets.token_hex(16)
        with _file(scope, temp, "create") as staged:
            try:
                result = _write(staged, data)
                if (_read(scope, name)["revision"] != revision or not os.path.samestat(
                        os.fstat(staged.fileno()), os.stat(temp, dir_fd=parent, follow_symlinks=False))):
                    raise HTTPException(409, "The file changed. Review it again.")
                os.replace(temp, name, src_dir_fd=parent, dst_dir_fd=parent)
                return result
            except BaseException:
                if os.path.samestat(os.fstat(staged.fileno()), os.stat(temp, dir_fd=parent, follow_symlinks=False)):
                    os.unlink(temp, dir_fd=parent)
                raise


def _search(scope, term):
    if not isinstance(term, str) or len(term) > 120 or re.search(r"[\\/:\x00-\x1f]|\.\.", term):
        raise HTTPException(400, "Use a filename search term.")
    matches = []
    with os.scandir(scope[0] if os.name == "nt" else scope[1]) as entries:
        for entry in islice(entries, MAX_SCAN):
            if term.casefold() not in entry.name.casefold() or not _eligible(entry.name):
                continue
            try:
                _read(scope, entry.name)
            except (HTTPException, OSError, ValueError):
                continue
            matches.append(entry.name)
            if len(matches) == MAX_RESULTS:
                break
    return {"content": "\n".join(sorted(matches, key=str.casefold))}


def execute_file(folder: dict, permissions: list[str], operation: str, filename: str,
                 content: str = "", revision: str = "", workspace: Path | None = None) -> dict:
    with _errors():
        if operation not in _REQUIRED or not isinstance(permissions, list) or not _REQUIRED[operation].issubset(permissions):
            raise HTTPException(403, "File operation not permitted.")
        with _registered(folder) as scope:
            if operation == "search":
                return _search(scope, filename)
            if not _eligible(filename):
                raise HTTPException(400, "Choose a direct .md or .txt filename.")
            if operation == "read":
                return _read(scope, filename)
            if operation == "copy":
                if not isinstance(workspace, Path):
                    raise HTTPException(403, "An agent workspace is required.")
                original = _read(scope, filename)
                if revision != "" and revision != original["revision"]:
                    raise HTTPException(409, "The file changed. Review it again.")
                target = f"{secrets.token_hex(12)}-{filename}"
                with _directory(str(workspace), workspace=True) as dest, _file(dest, target, "create") as stream:
                    _write(stream, original["content"].encode())
                return {**original, "saved_path": str(workspace / target)}
            if not isinstance(content, str):
                raise HTTPException(400, "Text content is required.")
            data = content.encode("utf-8")
            _text(data)
            if operation == "modify":
                return _modify(scope, filename, data, revision)
            with _file(scope, filename, "create") as stream:
                return _write(stream, data)
