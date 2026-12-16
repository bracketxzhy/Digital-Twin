from pathlib import Path

from fastapi import HTTPException
from fastapi.responses import FileResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware

from backend.app.main import app
from backend.app.environment import router as environment_router

app.include_router(environment_router)

app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])

FRONTEND = Path(__file__).resolve().parents[2] / "frontend"
ASSETS = {name: FRONTEND / name for name in ("app.js", "api.js", "preferences.js", "panels.js", "scene.js", "environment.js", "environment.css", "world.css", "sprout.svg")}
VENDOR = {name: FRONTEND / "node_modules" / "three" / "build" / name for name in ("three.module.js", "three.core.js")}


def asset_from(files: dict[str, Path], name: str) -> FileResponse:
    path = files.get(name)
    if path is None or not path.is_file():
        raise HTTPException(status_code=404, detail="Asset not found")
    media_type = "text/javascript" if name.endswith(".js") else None
    return FileResponse(path, media_type=media_type, headers={"Cache-Control": "no-cache"})


@app.get("/", include_in_schema=False)
def world() -> FileResponse:
    return FileResponse(FRONTEND / "index.html", headers={"Cache-Control": "no-cache"})


@app.get("/about", include_in_schema=False)
def about() -> FileResponse:
    return FileResponse(FRONTEND.parent / "docs" / "index.html", headers={"Cache-Control": "no-cache"})


@app.get("/assets/{name}", include_in_schema=False)
def frontend_asset(name: str) -> FileResponse:
    return asset_from(ASSETS, name)


@app.get("/vendor/{name}", include_in_schema=False)
def vendor_asset(name: str) -> FileResponse:
    return asset_from(VENDOR, name)
