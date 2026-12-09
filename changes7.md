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
