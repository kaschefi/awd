import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useMemo,
  useEffect,
  useRef,
} from 'react';
import { state, saveBookmarksToStorage } from '../state.js';
import { parseServerMessage, type ClientMessage } from '../types/wsProtocol.js';

export type WsConnectionStatus = 'Connecting…' | 'Live' | 'Disconnected' | 'Reconnecting…';

export interface BookmarkContextValue {
  bookmarks: string[];
  isBookmarked: (id: string) => boolean;
  toggleBookmark: (id: string) => void;
  wsStatus: WsConnectionStatus;
  myName: string | null;
  onlineNames: string[];
  reconnect: () => void;
}

export const BookmarkContext = createContext<BookmarkContextValue | undefined>(undefined);

export interface BookmarkProviderProps {
  children: React.ReactNode;
  initialBookmarks?: string[];
}

export const BookmarkProvider: React.FC<BookmarkProviderProps> = ({
  children,
  initialBookmarks,
}) => {
  const [bookmarks, setBookmarks] = useState<string[]>(() => initialBookmarks ?? []);
  const [wsStatus, setWsStatus] = useState<WsConnectionStatus>('Connecting…');
  const [myName, setMyName] = useState<string | null>(null);
  const [onlineNames, setOnlineNames] = useState<string[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const isUnmountingRef = useRef(false);
  const hasTriedAutoReconnectRef = useRef(false);
  const reconnectTimerRef = useRef<number | null>(null);

  const connect = useCallback((isReconnect: boolean) => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.addEventListener('open', () => {
      console.log('[WS Client] open:', wsUrl);
      hasTriedAutoReconnectRef.current = false;
      setWsStatus('Live');

      if (isReconnect) {
        const req: ClientMessage = { type: 'request-state' };
        ws.send(JSON.stringify(req));
        console.log('[WS Client] Reconnected — sent request-state');
      }
    });

    ws.addEventListener('message', (event) => {
      console.log('[WS Client] message:', event.data);
      const msg = parseServerMessage(String(event.data));
      if (!msg) {
        console.warn('[WS Client] Ignored invalid or unknown server message:', event.data);
        return;
      }

      switch (msg.type) {
        case 'welcome':
          setMyName(msg.name);
          break;
        case 'presence-updated':
          setOnlineNames(msg.names);
          break;
        case 'workspace-state':
        case 'bookmarks-updated':
          setBookmarks(msg.bookmarks);
          state.bookmarks = msg.bookmarks;
          saveBookmarksToStorage();
          break;
        case 'error':
          console.warn('[WS Client] Server rejected message:', msg.message);
          break;
      }
    });

    ws.addEventListener('error', (event) => {
      console.error('[WS Client] error:', event);
    });

    ws.addEventListener('close', (event) => {
      console.log(`[WS Client] close: code=${event.code}, wasClean=${event.wasClean}`);
      setOnlineNames([]);
      if (isUnmountingRef.current) return;

      if (!hasTriedAutoReconnectRef.current) {
        hasTriedAutoReconnectRef.current = true;
        setWsStatus('Reconnecting…');
        console.log('[WS Client] Scheduling one automatic reconnect in 2000ms…');
        reconnectTimerRef.current = window.setTimeout(() => {
          connect(true);
        }, 2000);
      } else {
        setWsStatus('Disconnected');
      }
    });
  }, []);

  useEffect(() => {
    isUnmountingRef.current = false;
    connect(false);

    return () => {
      isUnmountingRef.current = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      wsRef.current?.close(1000, 'Provider unmounted');
      wsRef.current = null;
    };
  }, [connect]);

  const reconnect = useCallback(() => {
    hasTriedAutoReconnectRef.current = false;
    setWsStatus('Reconnecting…');
    connect(true);
  }, [connect]);

  const toggleBookmark = useCallback((id: string) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      console.warn('[WS Client] Cannot toggle bookmark while disconnected');
      return;
    }
    const payload: ClientMessage = { type: 'toggle-bookmark', evidenceId: id };
    ws.send(JSON.stringify(payload));
  }, []);

  const isBookmarked = useCallback((id: string) => bookmarks.includes(id), [bookmarks]);

  const value = useMemo<BookmarkContextValue>(
    () => ({
      bookmarks,
      isBookmarked,
      toggleBookmark,
      wsStatus,
      myName,
      onlineNames,
      reconnect,
    }),
    [bookmarks, isBookmarked, toggleBookmark, wsStatus, myName, onlineNames, reconnect]
  );

  return <BookmarkContext.Provider value={value}>{children}</BookmarkContext.Provider>;
};

export const useBookmarks = (): BookmarkContextValue => {
  const context = useContext(BookmarkContext);
  if (!context) {
    throw new Error('useBookmarks must be used within a BookmarkProvider');
  }
  return context;
};
