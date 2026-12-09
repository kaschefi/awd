/**
 * Shared WebSocket message protocol (Demo 4).
 * Discriminated unions ensure every message type carries only its valid payload.
 */

export type ClientMessage =
  | { type: 'toggle-bookmark'; evidenceId: string }
  | { type: 'request-state' };

export type ServerMessage =
  | { type: 'welcome'; name: string }
  | { type: 'workspace-state'; bookmarks: string[] }
  | { type: 'bookmarks-updated'; bookmarks: string[] }
  | { type: 'presence-updated'; names: string[] }
  | { type: 'error'; message: string };

export function parseServerMessage(raw: string): ServerMessage | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !('type' in parsed)) {
      return null;
    }

    const msg = parsed as Record<string, unknown>;
    switch (msg.type) {
      case 'welcome':
        return typeof msg.name === 'string' ? { type: 'welcome', name: msg.name } : null;
      case 'workspace-state':
        return Array.isArray(msg.bookmarks) &&
          msg.bookmarks.every((id) => typeof id === 'string')
          ? { type: 'workspace-state', bookmarks: msg.bookmarks }
          : null;
      case 'bookmarks-updated':
        return Array.isArray(msg.bookmarks) &&
          msg.bookmarks.every((id) => typeof id === 'string')
          ? { type: 'bookmarks-updated', bookmarks: msg.bookmarks }
          : null;
      case 'presence-updated':
        return Array.isArray(msg.names) && msg.names.every((n) => typeof n === 'string')
          ? { type: 'presence-updated', names: msg.names }
          : null;
      case 'error':
        return typeof msg.message === 'string' ? { type: 'error', message: msg.message } : null;
      default:
        return null;
    }
  } catch {
    return null;
  }
}
