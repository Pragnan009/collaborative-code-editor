# Collaborative Code Editor

A collaborative code editor built with **React**, **Monaco Editor**, **Yjs**, and **y-websocket**, featuring a dark Login / Room Entry page, separate `LoginPage` and `EditorPage` components, live active-user badges, and synced language selection (JavaScript, TypeScript, Python, C, C++, HTML, CSS, JSON).

## Run Locally

### 1. Start the WebSocket & Auth Server
```bash
cd server
npm install
npm start
```
The server runs on `http://localhost:1234`.

### 2. Start the React Frontend
```bash
cd client
npm install
npm run dev
```
Open the URL printed by Vite (typically `http://localhost:5173`) in two browser tabs, create a room in the first tab, and join with the same Room ID and passcode in the second tab.
