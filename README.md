# Digital Twin World

Meet your AI assistant in a small voxel house. Talk to your twin, choose which memories to keep, and pick a tool from the wall. When a task finishes, your twin walks outside to deliver the news.

**[Interactive tour](https://bracketxzhy.github.io/Digital-Twin/)** · Download the HTML file and open it in a browser, or visit [the local tour](http://127.0.0.1:8000/about) while the app is running. The tour uses the same Three.js scene, panels, and controls as the app, with temporary sample data and scripted replies. It does not access your data or call an AI service. Press 1–7 to switch tour stops. Run `npm --prefix frontend run build:tour` after changing the frontend to regenerate the standalone page.

## Run locally

Use Python 3.11+, Node.js 18+, and a desktop browser with WebGL 2. From the project root in Windows PowerShell:

```powershell
py -m venv .venv
```

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

```powershell
npm.cmd --prefix frontend ci
```

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.app.web:app --host 127.0.0.1 --port 8000
```

Open [the world](http://127.0.0.1:8000/). Press `Ctrl+C` to stop the server. Only the last command is needed on subsequent runs.

## Configure a model (optional)

The world, memory editor, local search, and reminders work without an API key. For chat and generation tools, create a `.env` file in the project root using your provider's settings. If it already exists, keep your current values.

```dotenv
AI_PROVIDER=openai-compatible
AI_BASE_URL=https://example.com/v1
AI_MODEL=your-model-name
AI_API_KEY=
```

Use an HTTPS endpoint compatible with Chat Completions. Restart the server after changing settings. The key stays on the server. The app streams responses when the provider supports streaming and labels non-streaming replies.

## A first visit

1. Click the house or press `E`. Click the door or press `Esc` to leave.
2. Open the **Memory Chest** on the left. Add a project memory called “Book club” with the text “Our next meeting is on Saturday.”
3. Choose the **compass** on the Tool Wall and search for “Book club”. This runs locally. Check the **Artifact Chest** on the right for the result.
4. With a model configured, click your twin and ask when the book club meets. Inspect the memory titles sent with that turn. Press `Enter` to send or `Shift+Enter` for a new line. Suggested memories are only stored after you approve them.
5. Choose the **feather**, enable relevant memories, and request an invitation. Return outside to see the completion message. Open the result, edit it, or download a text copy.

The other tools analyze text, organize supplied sources, plan tasks, or draft workflows. Research does not browse the web. Automation does not perform external actions. Tools are launched manually from the wall.

## Explore the agent environment

Drag the outdoor scene to orbit within limits. Use the wheel to zoom. The oak fence grows around the active agent’s house as you add neighboring agents or authorize folders. For a single zone, the road ends at the gate. Separate yards get connecting paths. Click the gate, an authorized plot, a marked resource tree, or any house. Entering a neighbor’s house switches to that agent’s data and recenters the world around it. Read-only plots stay green; writable plots grow crops after a successful write.

### Demo walkthrough

1. Create a disposable folder outside the application, with a small UTF-8 `sample.md` file. Enter the house, click the twin, and type `Please update sample.md in my Oak project.` The local parser opens an editable task form. Check the operation and file name, then supply the absolute folder path. Alternatively choose **Gate → File task**.
2. Watch the twin walk to the gate. Grant **Read** and **Modify** for this server session. The twin walks to the plot; inspect the original and enter replacement text. Optionally choose **Ask your twin to draft an edit**. This step requires separate consent to send the original text and instructions to your configured provider. Generating a draft does not write to disk. Check the replacement before selecting **Confirm overwrite**.
3. Reopen the plot, select **Copy to workspace**, and enter `sample.md`. After delivery, select **Open result** on the doorstep notification. The file copy and the artifact text are distinct; editing or deleting the artifact does not edit or delete the disk copy.
4. Under **Gate**, inspect **Access log**, revoke access, and request the same folder again. Choose **Deny**. No file operation should occur. The gate also lets you narrow permissions or grant access until revoked.
5. Under **Time**, preview sunrise (07:00), day (12:00), sunset (18:00), and night (23:00). Switch back to **Local time** to use the device clock. The default transition hours are 06, 08, 17, and 19. Change them in increasing order. These are lighting presets, not a weather feed.
6. Click the **wooden + sign** by the front door to add an editor to the existing zone and a planner in a new zone. In **Agents**, choose **Visit** to request feedback on a short, non-sensitive paragraph. **Messages** shows the request, reply, and sender’s follow-up. Switch agents to inspect independent memories and permissions. No agent inherits grants, even inside the same fence. Explicit imports copy selected enabled memories only.

### Practical limits

- Up to four agents and four authorized plots per agent. Enter existing absolute local directory paths manually. A server session ends on process restart, not tab close. Revocation prevents subsequent operations but cannot recall content already read, saved or sent.
- File operations support direct-child UTF-8 `.md` and `.txt` files up to 64 KiB, subject to name and file-type restrictions. Search examines up to 256 directory entries and returns at most 40 matching filenames. Windows edits use exclusive in-place writes, not crash-atomic replacements. Use backups for important documents.
- Read, create, modify, filename search, and copy into a managed workspace are supported. No recursive operations, external moves, delete permission, arbitrary code editing, or automatic multi-folder task chains. One active field job per agent. The page must remain active to advance walking and dispatch operations. A manual operation already in progress cannot be undone by cancelling the animation.
- Chat recognizes simple English file requests, not unrestricted natural-language plans. Always check the prefilled operation, folder and filename. The app never automatically grants a path. Model drafting and collaboration use the configured provider. Collaboration passes explicit text and agent roles, not private memories, grants or files. Do not paste secrets. Either agent can disable communication.
- Marked resource trees represent connection entries. Only the local folder connector performs operations. Application and cloud entries remain **Not Connected**. Background forest trees are scenery. The standalone tour includes the fenced yard, camera controls, and indoor and outdoor lighting. Agents and folder operations require the local app.

## Storage and privacy

SQLite schema version 1 adds the default `home` agent and reserves separate record namespaces. Existing memory, artifact, event and task rows keep their original identifiers. The application applies the migration on first use. Back up `.twin.sqlite3` before upgrading. Managed files live under `.twin-data/workspaces/<agent>/<label>/`. Keep `.twin-data/`, `.env` and the database private. Browser history is keyed by agent. The access log records filenames and outcomes; pending edits may store file text locally. Use one server process and only trusted local clients: agent selection is not authentication or an OS sandbox.

This is a single-user application. Keep the server on loopback; it has no account or tenant isolation. Memories, artifacts, tasks, and events live in `.twin.sqlite3`. Conversation history stays in the current browser. Model requests send relevant inputs, conversation context, and selected memories to your configured provider. Never distribute your `.env` or database.

Task completion and scheduled reminders produce persistent backend events. The browser polls for pending events while visible. **Trigger demo event** in Settings is the only simulated notification and is explicitly labeled.

## Project layout

- `frontend/scene.js` — Three.js scenes, lighting, procedural geometry, route following, and animation.
- `frontend/environment.js` and `environment.css` — world controls, file review, agent management, and collaboration.
- `frontend/app.js`, `api.js`, `panels.js`, `preferences.js` — scene integration, chat, request scope, and browser persistence.
- `backend/app/agents.py`, `storage.py`, `main.py` — identity, messaging, scoped data, and migration.
- `backend/app/environment.py`, `files.py`, `web.py` — permission and job lifecycle, file engine, and local routes.
- `docs/index.html` — self-contained static tour, suitable for static hosting without the backend.
- `tests/` — local regression tests using isolated data and simulated provider responses.

## Verify

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

```powershell
npm.cmd --prefix frontend run check
```

`/api/health` reports local server health, not provider availability. See `/docs` for the API reference.
