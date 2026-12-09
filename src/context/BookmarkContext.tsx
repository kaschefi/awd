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

  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.addEventListener('open', () => {
      console.log('[WS Client] open:', wsUrl);
      setWsStatus('Live');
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
      }
    });

    ws.addEventListener('error', (event) => {
      console.error('[WS Client] error:', event);
    });

    ws.addEventListener('close', (event) => {
      console.log(`[WS Client] close: code=${event.code}, wasClean=${event.wasClean}`);
      setWsStatus('Disconnected');
      setOnlineNames([]);
    });

    return () => {
      ws.close(1000, 'Provider unmounted');
      wsRef.current = null;
    };
  }, []);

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
    }),
    [bookmarks, isBookmarked, toggleBookmark, wsStatus, myName, onlineNames]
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
