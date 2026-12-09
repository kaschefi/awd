import React, { useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePortalData } from '../../hooks/usePortalData.js';
import { BookmarkContext } from '../../context/BookmarkContext.js';
import { BookmarkedEvidenceList } from './BookmarkedEvidenceList.js';
import { NotesList } from './NotesList.js';
import { HypothesisForm } from './HypothesisForm.js';
import { state } from '../../state.js';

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
  const wsStatus = bookmarkContext?.wsStatus ?? 'Disconnected';
  const myName = bookmarkContext?.myName ?? null;
  const onlineNames = bookmarkContext?.onlineNames ?? [];
  const reconnect = bookmarkContext?.reconnect;

  const statusColor =
    wsStatus === 'Live'
      ? '#22c55e'
      : wsStatus === 'Reconnecting…' || wsStatus === 'Connecting…'
        ? '#f59e0b'
        : '#ef4444';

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
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <strong>Live Connection:</strong>{' '}
          <span
            style={{
              display: 'inline-block',
              padding: '0.15rem 0.55rem',
              borderRadius: '999px',
              fontSize: '0.8rem',
              fontWeight: 600,
              backgroundColor: statusColor,
              color: '#0b1120',
            }}
          >
            {wsStatus}
          </span>
          {wsStatus === 'Disconnected' && reconnect && (
            <button
              type="button"
              className="btn btn-small btn-secondary"
              onClick={reconnect}
            >
              Reconnect
            </button>
          )}
          {myName && (
            <span>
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
