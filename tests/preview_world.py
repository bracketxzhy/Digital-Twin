"""Browser acceptance server: disposable store and sandboxed test folder."""
from tempfile import TemporaryDirectory
from pathlib import Path
from backend.app.web import app
from backend.app import agents, files
from backend.app.storage import get_store, TwinStore

sandbox = TemporaryDirectory(prefix='oak-world-')
folder = Path(sandbox.name)
agents.PROJECT_ROOT = files.PROJECT_ROOT = folder / 'test-app'
original_register = files.register_folder
from backend.app import environment
from fastapi import HTTPException


def temporary_only(path):
    if Path(path) not in (folder, folder / 'outside'):
        raise HTTPException(403, 'This preview only accepts the disposable test directories.')
    return original_register(path)


environment.register_folder = temporary_only
(folder / 'sample.md').write_text('Original note', encoding='utf8')
(folder / 'outside').mkdir()
(folder / 'outside' / 'sample.md').write_text('Do not edit', encoding='utf8')
db = TwinStore(':memory:')
app.dependency_overrides[get_store] = lambda: db
print('Test plot:',folder,flush=True)
