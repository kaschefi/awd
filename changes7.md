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

---

## Demo 3 — Client identity and presence

### What was implemented
- Updated `server/server.js` to maintain an authoritative `clients` `Map<WebSocket, string>` mapping each active connection to a randomly generated display name (`Investigator-10` through `Investigator-99`).
- On `connection`, the server assigns a unique name, sends `{ type: "welcome", name }` to the new client, and broadcasts `{ type: "presence-updated", names }` to all connected clients.
- On `close`, the server removes the client from `clients` and broadcasts the updated `presence-updated` list so remaining tabs immediately see the user leave.
- Updated `src/components/workspace/WorkspaceView.tsx` to display the current user's assigned name (`You: Investigator-XX`) and the live list of connected investigators (`Online (N)`).

### Questions & Answers

- **Where does the authoritative list of connected users live?**
  On the server (in the in-memory `clients` `Map`). Clients only render the latest `presence-updated` list pushed by the server.
- **What should happen to a user's presence entry when their connection closes?**
  The server immediately removes that socket from `clients` in the `close` handler and broadcasts the updated `names` list to all remaining connected clients.
- **How could a tab crash or a laptop lose power make presence temporarily inaccurate?**
  When a tab crashes or loses power abruptly, the browser cannot send a WebSocket `close` frame. The server's `close` event won't fire until the OS TCP keep-alive times out (or a server-side ping/heartbeat detects the dead socket), leaving a "ghost" user in the presence list temporarily.
- **What extra information would be needed to show which evidence item someone is viewing?**
  Each client's presence record would need to store an object such as `{ name: string, viewingEvidenceId: string | null }`, and the client would need to send a message whenever it opens or leaves an evidence item so the server can update the map and broadcast the new presence state.

---

## Demo 4 — Small typed message protocol

### What was implemented
- Created `src/types/wsProtocol.ts` defining the discriminated-union protocol (`ClientMessage` and `ServerMessage`) plus a runtime type guard `parseServerMessage(raw)` for defensive client-side parsing.
- Updated `src/components/workspace/WorkspaceView.tsx` to parse incoming frames with `parseServerMessage` and handle them via a type-safe `switch (msg.type)`.
- Added JSDoc `@typedef` imports of `ClientMessage` and `ServerMessage` in `server/server.js` so the Node server and browser client share the exact same contract.

### Questions & Answers

- **Why is a `type` discriminator safer and clearer than one object with many optional properties?**
  A discriminated union makes invalid property combinations impossible at compile time (e.g., a `welcome` message cannot carry `bookmarks` instead of `name`) and lets TypeScript automatically narrow the exact payload inside each `switch (msg.type)` branch without defensive optional-chaining everywhere.
- **How are the message types shared between the browser and Node server, and what problem does that prevent?**
  Both sides reference `src/types/wsProtocol.ts` (direct TS import on the frontend, JSDoc `@typedef` import in `server/server.js`). This prevents protocol drift—mismatched message names or field shapes between client and server.
- **How would you add a message for a note update without changing the existing bookmark message shape?**
  Add a new member to the union—e.g. `| { type: "update-note"; evidenceId: string; text: string }`—and handle the new `case "update-note":` branch. Existing bookmark message types remain untouched.
- **Where should runtime validation be added?**
  At the network boundary where untrusted JSON enters—primarily on the **server** before processing any `ClientMessage`, and defensively on the **client** (`parseServerMessage`) when receiving frames from the network.

---

## Demo 5 — In-memory shared server state

### What was implemented
- Refactored the WebSocket session state in `server/server.js` into an encapsulated `workspaceSession` object holding `clients` (`Map<WebSocket, string>`) and `bookmarks` (`Set<string>`), with `join(ws)`, `leave(ws)`, `sendState(ws)`, `broadcast(payload)`, and `broadcastPresence()`.
- Newly connected clients immediately receive `{ type: "welcome", name }`, `{ type: "workspace-state", bookmarks }`, and a `presence-updated` broadcast.
- Added handling for `{ type: "request-state" }` so any client can re-request the current bookmark snapshot.

### Questions & Answers

- **Why should the server be the source of truth for shared bookmarks instead of trusting each browser's local state?**
  If each browser treated its own local state as authoritative, tabs would quickly diverge when multiple users toggle bookmarks or join late. A single server-side source of truth guarantees all connected clients converge to the exact same bookmark set.
- **What is lost when the server restarts, and why is that acceptable for this exercise?**
  The in-memory `bookmarks` set and `clients` map are cleared when the Node process restarts. That is acceptable here because the exercise focuses on real-time multiuser synchronization rather than persistence.
- **What would need to change to support two isolated sessions instead of one?**
  Replace the single `workspaceSession` object with a `Map<string, WorkspaceSession>` keyed by a `sessionId` (e.g., from a URL query param or join message), and scope every `join`, `leave`, `toggle`, and `broadcast` to that specific session's connections and bookmark set.
- **Why might a database or session store be needed in a production version?**
  In production, bookmarks must survive server restarts/deployments, and horizontal scaling (multiple Node instances behind a load balancer) requires a shared store (e.g., PostgreSQL + Redis pub/sub) so all instances share the same state and broadcasts.

---

## Demo 6 — Live bookmark updates

### What was implemented
- Added `toggleBookmark(evidenceId)` to `workspaceSession` in `server/server.js`, which updates the in-memory `bookmarks` `Set` and broadcasts `{ type: "bookmarks-updated", bookmarks }` to every connected client.
- Lifted the WebSocket connection into `src/context/BookmarkContext.tsx` so both the Evidence view and the Workspace view share one live connection, presence list, and server-backed `bookmarks` state.
- Calling `toggleBookmark(id)` sends `{ type: "toggle-bookmark", evidenceId: id }` over WebSocket; all tabs update their React state when `workspace-state` or `bookmarks-updated` arrives.
- Added a `Remove` button in `src/components/workspace/BookmarkedEvidenceList.tsx` (disabled when not `Live`) so bookmarks can be toggled from either the Evidence page or the Workspace.

### Questions & Answers

- **Trace one toggle from the button click through the client message, server update, broadcast, and React state update.**
  1. User clicks Bookmark/Remove → `toggleBookmark(evidenceId)` runs in `BookmarkContext`.
  2. Client sends `{"type":"toggle-bookmark","evidenceId":"EV-01"}` over WebSocket.
  3. Server parses the message and calls `workspaceSession.toggleBookmark("EV-01")`, adding or deleting it from the in-memory `Set`.
  4. Server broadcasts `{"type":"bookmarks-updated","bookmarks":[...]}` to all connected clients in `workspaceSession.clients`.
  5. Each tab's `BookmarkContext` receives `bookmarks-updated`, calls `setBookmarks(msg.bookmarks)`, and React re-renders the updated bookmark UI in every tab without a reload.
- **Why is broadcasting the complete bookmark set simpler for this small app than broadcasting a sequence of individual operations?**
  Because the set is small, sending the full array is idempotent and self-healing—every client always converges to the exact server state without needing sequence numbers, ordering checks, or delta-application logic.
- **Should the sender receive its own broadcast or update optimistically? Explain the choice.**
  In this app, the sender waits for its own broadcast (server-confirmed updates). It avoids rollback complexity if a message is rejected or dropped, and keeps one uniform update path for all tabs—with local WebSocket latency of a few milliseconds, it still feels instant.
- **How would you reduce message size if the shared state became very large?**
  Send small incremental deltas (e.g., `{ type: "bookmark-added", evidenceId, version }` / `bookmark-removed`) with monotonic version numbers, and only send a full snapshot on initial join or when a client detects a version gap.

---

## Demo 7 — Why bookmarks are easy to synchronize

### Verification
- On the server (`server/server.js`), shared bookmarks are stored in a `Set<string>` (`workspaceSession.bookmarks`), where each evidence ID is simply present or absent.
- On the client (`BookmarkContext.tsx` and `BookmarkedEvidenceList.tsx`), the React UI derives its displayed bookmarks directly from the latest server-provided `bookmarks` array (`evidence.filter((ev) => bookmarks.includes(ev.id))`), preventing local state drift.

### Questions & Answers

- **What kind of conflict is structurally avoided when two users bookmark different evidence items?**
  Lost-update / overwrite conflicts are avoided: toggling `EV-01` and toggling `EV-02` modify disjoint members of the set, so both changes coexist cleanly in the resulting set.
- **Why is synchronizing a set of ids simpler than synchronizing the contents of a shared text note?**
  A set of IDs has no character ordering, cursor positions, or partial overlapping edits—only binary membership (`present` or `absent`). Synchronizing free-form text requires merging concurrent edits at shifting offsets (e.g., OT, CRDTs, or locking) to avoid losing or corrupting text.
- **What happens if two users toggle the same evidence item at nearly the same time?**
  Node's single-threaded event loop processes the two `toggle-bookmark` messages sequentially: the first toggles the ID on (or off) and the second immediately toggles it back. Both clients converge to the same final state, though the second user's intent may be inverted (which is why explicit `add`/`remove` actions are safer than `toggle` in larger systems).
- **How could the server attach a version number if the application later needed to detect stale writes?**
  The server can keep a monotonically increasing integer `version` incremented on every state change and include it in `workspace-state` and `bookmarks-updated`. Clients send back their last-seen `baseVersion` with each write; if `baseVersion !== serverVersion`, the server detects a stale write and can reject it or notify the client.

---

## Demo 8 — Disconnect and reconnect

### What was implemented
- Updated `src/context/BookmarkContext.tsx` to track connection status (`Live`, `Reconnecting…`, `Disconnected`), attempt **one automatic reconnect** after a 2-second delay on an unexpected `close`, and explicitly send `{ type: "request-state" }` once reconnected so the client re-synchronizes with the server's current bookmark set.
- Exposed a manual `reconnect()` helper for retrying after a failed automatic reconnect.
- Updated `src/components/workspace/WorkspaceView.tsx` to display a color-coded status pill (`Live`, `Reconnecting…`, `Disconnected`) and a `Reconnect` button when `Disconnected`.

### Questions & Answers

- **Why must a reconnect request the current state instead of assuming the browser did not miss anything?**
  While the client was disconnected, other users may have toggled bookmarks or the server may have restarted with a fresh in-memory state. Requesting `workspace-state` on reconnect guarantees the client catches up to the authoritative state.
- **What should the user see while the app is disconnected, and why should local bookmark clicks be handled deliberately during that period?**
  The user should see a clear `Reconnecting…` or `Disconnected` status indicator, and bookmark toggle buttons should be disabled (or rejected with a warning) so the UI never misleads the user into thinking a bookmark was saved when it could not be sent to the server.
- **What would a heartbeat detect that browser `close` and `error` events might not detect promptly?**
  A "half-open" TCP connection (e.g., silent Wi-Fi drop, unplugged router, or frozen peer where no TCP FIN/RST packet is ever received). Without a periodic ping/pong heartbeat, the browser may believe the socket is still open for minutes before firing `close`/`error`.

---

## Demo 9 — Validation and security boundaries

### What was implemented
- Added `{ type: "error"; message: string }` to `ServerMessage` and `parseServerMessage` in `src/types/wsProtocol.ts`.
- Updated `server/server.js` to load valid evidence IDs from `public/data/evidence.json` into `validEvidenceIds` (`Set<string>`) and validate every incoming WebSocket frame with `validateClientMessage(raw)`:
  - Rejects malformed JSON
  - Rejects non-object payloads or unknown `type` values
  - Rejects `toggle-bookmark` messages with a non-string or non-existent `evidenceId`
- Invalid messages return `{ type: "error", message: "..." }` and are logged without crashing the server or mutating `workspaceSession.bookmarks`.
- Updated `src/context/BookmarkContext.tsx` to log server `error` responses via `console.warn`.

### Questions & Answers

- **Why can the server not trust TypeScript types or the browser UI to validate a message?**
  TypeScript types are erased at compile time and do not exist at runtime on the network. Any client can bypass the React UI using DevTools, `wscat`, or a custom script to send malformed JSON, unknown message types, or arbitrary evidence IDs directly to `/ws`.
- **Without sign-in, what security boundary does validation still provide, and what does it not provide?**
  Validation protects **data integrity and server stability** (preventing crashes, invalid types, and bogus IDs from polluting shared state). Without authentication, it does **not** provide identity verification, access control/authorization, or protection against spam/DoS.
- **How could a malicious client impersonate a display name in the current design?**
  In the current design, the server assigns random `Investigator-XX` names so clients cannot directly pick a name; however, if clients were allowed to supply a display name without authentication, a malicious client could send any name (e.g., `Lead-Detective`) to impersonate another user. Even now, without auth, a client can open many connections to spoof multiple investigators in the presence list.

---

## Demo 10 — Data flow and limitations

### Complete Data Flow for One Bookmark Change

```text
button click (Evidence / Workspace UI)
→ WebSocket message: { type: "toggle-bookmark", evidenceId }
→ server validation (validateClientMessage + validEvidenceIds) and in-memory Set update
→ broadcast: { type: "bookmarks-updated", bookmarks: [...] } to all clients in workspaceSession
→ React state: BookmarkContext calls setBookmarks(msg.bookmarks)
→ updated bookmark UI: BookmarkedEvidenceList & Evidence views re-render in all tabs
```

### Limitations of This Exercise
- **In-memory state only:** Restarting `pnpm server` clears all shared bookmarks and presence state.
- **Single global session:** All connected tabs share one Workspace room rather than isolated per-case rooms.
- **No authentication or authorization:** Any client can connect, appear in the presence list, and toggle any valid bookmark.
- **Basic resilience only:** Performs one automatic reconnect after 2 seconds, without exponential backoff, offline queueing, or ping/pong heartbeats.
- **Set-like state only:** Full-set broadcasts work well for small bookmark lists, but would not scale to large datasets or collaborative free-text notes without deltas, versioning, or conflict-resolution algorithms.

### Questions & Answers

- **Pick one step in the diagram and explain what would break if it silently stopped happening and how you would notice.**
  If the **broadcast** step silently stopped happening, the server's in-memory `Set` would still update (so a page reload would show the new bookmark), but clicking the button would produce no live UI update in either the sender's tab or any other tab. You would diagnose it in **DevTools → Network → WS → Messages**: you would see the outgoing `toggle-bookmark` frame with no corresponding incoming `bookmarks-updated` frame.
- **Which parts of the design would need to change for a production multiuser application, and which parts could remain?**
  - **Need to change:** Add authentication/authorization during the WebSocket handshake, persist bookmarks in a database and use Redis pub/sub (or similar) to broadcast across multiple server instances, isolate rooms via `Map<sessionId, Session>`, add heartbeats + exponential backoff, and enforce rate limits.
  - **Can remain:** The shared discriminated-union message protocol (`ClientMessage` / `ServerMessage`), server-as-source-of-truth architecture, strict server-side runtime validation at the boundary, and React deriving UI cleanly from server-pushed state.
