# CollabCode

A real-time collaborative code editor built with **React**, **Vite**, **Monaco Editor**, **Yjs**, and **y-websocket**. Create or join passcode-protected rooms, edit multiple files in tabs with live collaborator cursors and name tags, and run code together with shared output.
(LIVE DEMO)[https://collaborative-code-editor-pragnan1.vercel.app/]
## Features

- **Room-based collaboration (no login required)**
  - Create a room with a generated Room ID and passcode, or join an existing one with a display name.
  - Passcode validation happens on the server; room codes and passcodes can be copied (and passcodes toggled visible/hidden) from the sidebar.
  - Rooms live in server memory and automatically delete when the last client disconnects. No client-side cache is kept.
- **Real-time CRDT editing & presence**
  - Powered by **Yjs** and **y-websocket** for conflict-free collaborative editing.
  - Active users list in the sidebar with unique colors and a `(You)` tag.
  - Live per-user remote cursor colors, selection highlights, and floating name tags synced through Yjs awareness.
- **Multi-tab & file management**
  - Open files in a local tab strip with close buttons (`×`), hidden scrollbar, and mouse-wheel horizontal scrolling.
  - Sticky `+` button beside the tabs to create `untitled-1`, `untitled-2`, ... files instantly.
  - Create files by name with automatic extension-based starter code (`client/src/basiccode.js`).
  - **Upload** multiple files at once (up to 500 KB each) with LF line-ending normalization and automatic duplicate renaming (e.g. `main-1.js`).
  - **Manage** mode to delete files (always keeps at least 1 file in a room).
  - One-click **Copy Code** and **Download** for the active file.
- **Monaco Editor experience**
  - Custom `collab-dark` theme (`#0d1117` / `#161b22`).
  - Automatic syntax highlighting for JavaScript (`.js`, `.jsx`), TypeScript (`.ts`, `.tsx`), Python (`.py`), C (`.c`, `.h`), C++ (`.cpp`, `.cc`, `.hpp`), HTML (`.html`), CSS (`.css`), JSON (`.json`), and Plain Text fallback.
  - Adjustable font size (`A-` / `A+`), bracket pair colorization, minimap, smooth scrolling, and a status bar (`Ln`, `Col`, `Spaces: 2`, `UTF-8`, language).
- **Remote code execution with shared output**
  - Run **JavaScript**, **TypeScript**, **Python**, **C**, and **C++** directly from the editor.
  - Includes optional `stdin` input and a room-wide Output panel synced via `Y.Map('output')`, showing which file was run and by whom.
  - Code execution is proxied through the Node.js server to the OnlineCompiler.io Piston-compatible API so API keys stay off the client.

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React, Vite (plain JavaScript), CSS |
| Editor | Monaco Editor (`@monaco-editor/react`) |
| Realtime Sync | Yjs, `y-websocket`, `y-monaco` |
| Backend | Node.js, `ws`, `y-websocket`, `dotenv` |
| Code Execution | OnlineCompiler.io Piston-compatible API (`POST /api/v2/piston/execute`) |
| Hosting | Vercel (frontend) & Render (backend) |

## Project Structure

```text
collab-code-editor/
├── client/
│   ├── src/
│   │   ├── components/
│   │   │   ├── LoginPage.jsx     # Create / Join room form
│   │   │   └── EditorPage.jsx    # Sidebar, tabs, Monaco editor, Yjs sync, upload & Run
│   │   ├── App.jsx               # Switches between LoginPage and EditorPage
│   │   ├── App.css               # Dark theme, layout, tabs, output panel, remote cursor styles
│   │   └── basiccode.js          # Language starter templates
│   ├── vite.config.js
│   └── package.json
├── server/
│   ├── server.js                 # WebSocket server, in-memory rooms, /run proxy endpoint
│   ├── .env                      # Local environment variables (gitignored)
│   └── package.json
├── .gitignore
└── README.md
```

## Local Setup

### Prerequisites

- **Node.js** (v18+ recommended)
- An API key from [OnlineCompiler.io](https://onlinecompiler.io/docs/piston) for the **Run** feature (free tier includes 100,000 runs/month, 46 languages, 512 MB memory, and a 30 s timeout).

### 1. Clone the repository

```bash
git clone [https://github.com/Pragnan009/collaborative-code-editor.git](https://github.com/Pragnan009/collaborative-code-editor.git)
cd collaborative-code-editor
```

### 2. Configure and start the backend (`server/`)

```bash
cd server
npm install
```

Create `server/.env`:

```env
PORT=1234
ONLINECOMPILER_API_KEY=your_api_key_here
```

Start the server:

```bash
node server.js
```

By default, the server runs on `http://localhost:1234` and accepts WebSocket connections on `ws://localhost:1234`.

### 3. Start the frontend (`client/`)

In a second terminal:

```bash
cd client
npm install
npm run dev
```

Open the local Vite URL printed in the terminal (usually `http://localhost:5173`).

> Locally, the client automatically falls back to `http://localhost:1234` and `ws://localhost:1234` if `VITE_API_URL` and `VITE_WS_URL` are not set.

## Environment Variables

### Backend (`server/.env` or Render Environment)

| Variable | Description | Example |
| --- | --- | --- |
| `PORT` | Port the HTTP + WebSocket server listens on | `1234` |
| `ONLINECOMPILER_API_KEY` | Server-side API key for OnlineCompiler.io (sent in `Authorization` header with no `Bearer` prefix) | `oc_...` |

### Frontend (`client/.env` or Vercel Environment Variables)

| Variable | Description | Example |
| --- | --- | --- |
| `VITE_API_URL` | Base URL of the backend API (no trailing slash) | `https://collaborative-code-editor-33zi.onrender.com` |
| `VITE_WS_URL` | WebSocket URL of the backend (no trailing slash) | `wss://collaborative-code-editor-33zi.onrender.com` |

## Deployment

### Backend on Render

- **Root Directory:** `server`
- **Build Command:** `npm install`
- **Start Command:** `node server.js`
- **Environment Variables:** Set `ONLINECOMPILER_API_KEY`. Render automatically assigns `PORT`.
- **Live URL:** `https://collaborative-code-editor-33zi.onrender.com`

### Frontend on Vercel

- **Root Directory:** `client`
- **Framework Preset:** Vite
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Environment Variables:** Set `VITE_API_URL` and `VITE_WS_URL` to your Render `https://` and `wss://` URLs (without trailing slashes).

## How Remote Cursors & Name Tags Work

`y-monaco` renders each remote collaborator's selection and caret with classes tied to their unique Yjs `clientId` (`.yRemoteSelection-<clientId>` and `.yRemoteSelectionHead-<clientId>`). `EditorPage.jsx` dynamically injects a `<style id="collab-cursor-styles">` element from the Yjs awareness `users` list to color each user's selection, cursor bar, and `::after` floating name tag in real time.

## Notes & Limitations

- **Ephemeral rooms:** Rooms and files are stored only in server memory and deleted as soon as the last user disconnects.
- **Render free tier sleep:** The backend spins down after ~15 minutes of inactivity, so the first connection after idle time may take a few seconds to wake up.
- **File uploads:** Accepted extensions are `.js`, `.jsx`, `.ts`, `.tsx`, `.py`, `.c`, `.cpp`, `.cc`, `.h`, `.hpp`, `.html`, `.css`, `.json`, and `.txt`, with a 500 KB per-file limit.
- **Security:** Never commit `server/.env` or expose `ONLINECOMPILER_API_KEY` inside `client/`.
