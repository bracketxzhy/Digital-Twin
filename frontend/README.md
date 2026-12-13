# Digital Twin World frontend

FastAPI serves the app and API from the same origin. No separate frontend server or build step is needed. Install Three.js with `npm.cmd --prefix frontend ci` from the repository root, then follow the [startup instructions](../README.md).

`index.html` hosts the canvas. `scene.js` builds the world and animates the twin. `app.js` coordinates interactions, `panels.js` renders the interface, and `api.js` handles requests and streaming responses.
