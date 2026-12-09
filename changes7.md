# Exercise 7 — Changes & Documentation

## Demo 1 — HTTP request-response vs. WebSockets

### Comparison: Exercise 6 `fetch()` vs. WebSocket

| Aspect | HTTP `fetch()` (Exercise 6) | WebSocket (`ws://` / `wss://`) |
|---|---|---|
| **Who can send data** | Client initiates every request; server can only reply to a request. | Bidirectional (full-duplex): both client and server can send messages independently at any time. |
| **Connection lifetime** | Short-lived, per request-response cycle (stateless). | Long-lived, persistent connection kept open until closed or dropped. |
| **Learning about server-side changes** | Client must ask again (reload, manual action, or periodic polling). | Server pushes updates immediately to connected clients without being asked. |

### Questions & Answers

- **Why would polling be less suitable for live bookmarks than a WebSocket?**
  Polling repeatedly sends HTTP requests on a timer even when nothing has changed, wasting network and server resources, while still introducing latency (up to the polling interval) before other tabs see a bookmark change.
- **Why does the app still need REST endpoints for case data even after the Workspace gains a WebSocket connection?**
  REST is ideal for initial resource loading, stateless CRUD, HTTP caching, and standard status codes/error handling. WebSockets are best reserved for live, real-time state synchronization (bookmarks and presence).
- **When would polling be a reasonable choice despite its disadvantages?**
  When updates are infrequent, a few seconds of delay is acceptable, or strict proxies/serverless environments make persistent connections impractical.
- **When would Server-Sent Events (SSE) be a better fit than WebSockets?**
  When real-time updates only need to flow one way (server → client), such as notifications, live feeds, or streaming responses, because SSE works over standard HTTP and has built-in automatic reconnection.

---

## Demo 2 — Minimal WebSocket lifecycle

### What was implemented
- Installed the `ws` package (`pnpm add ws`).
- Updated `server/server.js` to wrap the Express app in `http.createServer(app)` and attach a `WebSocketServer` at path `/ws` on the same port (`3001`). The server logs `open`, `message`, `close`, and `error` events and sends back an acknowledgement (`Ack from server: "..."`) for each incoming message.
- Updated `vite.config.js` to proxy `/ws` to `ws://localhost:3001` with `ws: true`.
- Updated `src/components/workspace/WorkspaceView.tsx` to open a `WebSocket` connection to `/ws`, send one initial greeting message on `open`, display the connection status (`Connecting…`, `Connected`, `Disconnected`, `Error`) and last server response in the Workspace UI, log `open`, `message`, `close`, and `error` events to the browser console, and cleanly close the socket (`1000`) on unmount.

### Questions & Answers

- **Why does a WebSocket connection begin with an HTTP-based handshake?**
  Starting with an HTTP `GET` request containing `Upgrade: websocket` and `Connection: Upgrade` allows WebSockets to reuse standard HTTP ports (`80`/`443`) and traverse existing HTTP proxies/infrastructure before upgrading to the full-duplex WebSocket protocol via `101 Switching Protocols`.
- **What is the difference between an open connection, a closed connection, and a failed connection attempt in the browser?**
  - **Open:** Handshake succeeded (`open` fired); `readyState === WebSocket.OPEN` and messages can be sent/received.
  - **Closed:** A previously open (or cleanly closed) connection has terminated (`close` fired, `readyState === WebSocket.CLOSED`).
  - **Failed attempt:** The handshake never succeeded (e.g., server offline); `open` never fires, and the browser fires `error` followed by `close` with `wasClean: false` and code `1006`.
- **How would you distinguish a deliberate client close from a network failure?**
  A deliberate close calls `ws.close(1000, ...)` and triggers `close` with `event.code === 1000` (Normal Closure) and `event.wasClean === true`. A network failure or abrupt server crash triggers `close` with `event.wasClean === false` and typically `event.code === 1006` (Abnormal Closure).
