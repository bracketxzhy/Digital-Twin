# Digital Twin World

Meet your AI assistant in a small voxel house. Talk to your twin, choose which memories to keep, and pick a tool from the wall. When a task finishes, your twin walks outside to deliver the news.

**[Interactive tour](docs/index.html)** · Download the HTML file and open it in a browser, or visit [the local tour](http://127.0.0.1:8000/about) while the app is running. The tour uses the same Three.js scene, panels, and controls as the app, with temporary sample data and scripted replies. It does not access your data or call an AI service. Press 1–7 to switch tour stops. Run `npm --prefix frontend run build:tour` after changing the frontend to regenerate the standalone page.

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

## Storage and privacy

This is a single-user application. Keep the server on loopback; it has no account or tenant isolation. Memories, artifacts, tasks, and events live in `.twin.sqlite3`. Conversation history stays in the current browser. Model requests send relevant inputs, conversation context, and selected memories to your configured provider. Never distribute your `.env` or database.

Task completion and scheduled reminders produce persistent backend events. The browser polls for pending events while visible. **Trigger demo event** in Settings is the only simulated notification and is explicitly labeled.

## Project layout

- `frontend/` — Three.js scenes, procedural textures, character animation, and browser controls.
- `backend/app/` — FastAPI routes, model adapter, SQLite storage, and task registry.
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
