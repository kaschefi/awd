import React, { useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePortalData } from '../../hooks/usePortalData.js';
import { BookmarkContext } from '../../context/BookmarkContext.js';
import { BookmarkedEvidenceList } from './BookmarkedEvidenceList.js';
import { NotesList } from './NotesList.js';
import { HypothesisForm } from './HypothesisForm.js';
import { state } from '../../state.js';
import { parseServerMessage } from '../../types/wsProtocol.js';

export interface WorkspaceViewProps {
  bookmarks?: string[];
  notesStore?: Record<string, string>;
  onOpenEvidence?: (evidenceId: string) => void;
}

export const WorkspaceView: React.FC<WorkspaceViewProps> = ({
  bookmarks: propBookmarks,
  notesStore: propNotesStore,
  onOpenEvidence,
}) => {
  const navigate = useNavigate();
  const { evidence, people, bookmarks: portalBookmarks } = usePortalData();
  const bookmarkContext = useContext(BookmarkContext);
  const bookmarks = propBookmarks ?? bookmarkContext?.bookmarks ?? portalBookmarks;
  // Demo 9 fix: Avoid duplicated state by consuming single source of truth directly
  const notes = propNotesStore ?? state.notesStore;

  const [wsStatus, setWsStatus] = useState<'Connecting…' | 'Connected' | 'Disconnected' | 'Error'>(
    'Connecting…'
  );
  const [myName, setMyName] = useState<string | null>(null);
  const [onlineNames, setOnlineNames] = useState<string[]>([]);

  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);

    ws.addEventListener('open', () => {
      console.log('[WS Client] open:', wsUrl);
      setWsStatus('Connected');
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
          // Handled in Demo 5 & Demo 6
          break;
      }
    });

    ws.addEventListener('error', (event) => {
      console.error('[WS Client] error:', event);
      setWsStatus('Error');
    });

    ws.addEventListener('close', (event) => {
      console.log(`[WS Client] close: code=${event.code}, wasClean=${event.wasClean}`);
      setWsStatus('Disconnected');
      setOnlineNames([]);
    });

    return () => {
      ws.close(1000, 'Workspace unmounted');
    };
  }, []);

  const handleOpenEvidence = (evidenceId: string) => {
    if (onOpenEvidence) {
      onOpenEvidence(evidenceId);
    } else {
      navigate('/evidence');
    }
  };

  return (
    <section id="view-workspace" className="view active">
      <h2>Investigator Workspace</h2>

      <div
        className="card"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
          padding: '0.75rem 1rem',
          marginBottom: '1.5rem',
        }}
      >
        <div>
          <strong>Live Connection:</strong> <span>{wsStatus}</span>
          {myName && (
            <span style={{ marginLeft: '1rem' }}>
              <strong>You:</strong> <code>{myName}</code>
            </span>
          )}
        </div>
        <div style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
          <strong>Online ({onlineNames.length}):</strong>{' '}
          {onlineNames.length > 0
            ? onlineNames.map((name, idx) => (
                <span key={name}>
                  {idx > 0 ? ', ' : ''}
                  {name === myName ? <strong>{name} (you)</strong> : name}
                </span>
              ))
            : 'None'}
        </div>
      </div>

      <div className="workspace-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem', marginBottom: '2rem' }}>
        <div className="workspace-col card">
          <h3>Bookmarked Evidence</h3>
          <BookmarkedEvidenceList
            evidence={evidence}
            bookmarks={bookmarks}
            onOpenEvidence={handleOpenEvidence}
          />
        </div>

        <div className="workspace-col card">
          <h3>Personal Notes</h3>
          <p className="hint-text" style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
            Notes are attached to evidence items from the Evidence Catalogue.
          </p>
          <NotesList
            evidence={evidence}
            notesStore={notes}
            onOpenEvidence={handleOpenEvidence}
          />
        </div>
      </div>

      <HypothesisForm people={people} evidence={evidence} />
    </section>
  );
};
