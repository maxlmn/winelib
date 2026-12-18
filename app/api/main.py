"""WineLib API. Run from app/api:  uvicorn main:app --reload"""
import importlib
import logging
import mimetypes
import os
import pkgutil
import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

import geo
import migrate
import nightly
import plugins
import reference
import routers
from db import engine
from hosts import HostCheck
from version import VERSION

# The installable app's manifest (app/web/static): not in every system's list of types
mimetypes.add_type("application/manifest+json", ".webmanifest")

# The app's own messages (reference updates, the maps...) next to uvicorn's, which keeps its own handlers
logging.basicConfig(level=logging.INFO, format="%(levelname)s:     %(name)s: %(message)s")

@asynccontextmanager
async def lifespan(app):
    migrate.upgrade(engine)  # the schema the code expects (migrations/): before anything reads the database
    reference.seed(engine)  # a new, empty database: regions, appellations, grapes, vineyards (app/api/data/reference/)
    reference.update(engine)  # what a newer version ships, by stable key (never overwriting, never re-adding)
    # The shape store is read once in the background, not on the first map request
    threading.Thread(target=geo.warm, name="warm-geo", daemon=True).start()
    nightly.start()  # the Maintenance tasks ticked "Every night"
    yield


app = FastAPI(title="WineLib API", lifespan=lifespan)
# Map shapes are mostly coordinates: gzip shrinks them ~4x. Level 5 is nearly as small as 9, several times faster
app.add_middleware(GZipMiddleware, minimum_size=1000, compresslevel=5)


class StoreFresh:
    """The shape store rebuilt while the app runs: what was read from it is forgotten (geo.fresh), before each request.
    A plain ASGI middleware: Starlette's @app.middleware("http") logs "No response returned" for every request a
    browser abandons (a page left while loading)."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http":
            geo.fresh()
        await self.app(scope, receive, send)


app.add_middleware(StoreFresh)
app.add_middleware(HostCheck)  # added last: the first to see a request


@app.get("/api/health")
def health():
    return {"ok": True, "version": VERSION}


# Mount every routers/<area>.py that defines `router`
for module in sorted(m.name for m in pkgutil.iter_modules(routers.__path__)):
    mod = importlib.import_module(f"routers.{module}")
    if hasattr(mod, "router"):
        app.include_router(mod.router)

# Plug-ins (plugins.py): their endpoints, wine actions and Maintenance tasks
app.include_router(plugins.router)
plugins.load(app)


def build_file(build, path):
    """The web build's file at this address, or None: never a file outside the build (an address with "..",
    an encoded slash or an absolute path is refused, the app's page served instead)"""
    if not path:
        return None
    root = os.path.realpath(build)
    file = os.path.realpath(os.path.join(root, path))
    try:
        inside = os.path.commonpath([file, root]) == root
    except ValueError:  # another drive (Windows)
        return None
    return file if inside and os.path.isfile(file) else None


# Serve the built SvelteKit app (app/web/build) with SPA fallback, so one container serves everything
WEB_BUILD = os.getenv("WEB_BUILD", os.path.join(os.path.dirname(__file__), "..", "web", "build"))
if os.path.isdir(WEB_BUILD):
    class Assets(StaticFiles):
        """The build's files under _app/immutable carry a hash of their content in their name: kept by the browser
        for good, not asked again at each page (on plain http there's no service worker to keep them)."""

        async def get_response(self, path, scope):
            response = await super().get_response(path, scope)
            if response.status_code == 200 and path.replace(os.sep, "/").startswith("immutable/"):
                response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
            return response

    app.mount("/_app", Assets(directory=os.path.join(WEB_BUILD, "_app")), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        if path.startswith("api/"):
            raise HTTPException(404, "Not found")
        file = build_file(WEB_BUILD, path)
        if file:
            return FileResponse(file)
        # the page itself names the build's files: asked again each time, so an update shows at once
        return FileResponse(os.path.join(WEB_BUILD, "index.html"), headers={"Cache-Control": "no-cache"})
