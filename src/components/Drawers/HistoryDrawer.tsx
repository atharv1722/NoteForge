import React, { useEffect, useState } from 'react';
import { History, RotateCcw, X } from 'lucide-react';
import type { PageHistorySnapshot } from '../../../shared/types';
import { extractPlainTextIndex } from '../../../shared/textExtractor';

function formatSnapshotTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const HistoryDrawer: React.FC<{
  open: boolean;
  currentTitle: string;
  currentWordCount: number;
  history: PageHistorySnapshot[];
  onRestoreSnapshot: (snapshot: PageHistorySnapshot) => void;
  onClose: () => void;
}> = ({
  open,
  currentTitle,
  currentWordCount,
  history,
  onRestoreSnapshot,
  onClose,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setSelectedId((prev) =>
      prev && history.some((s) => s.id === prev) ? prev : history[0]?.id ?? null
    );
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, history, onClose]);

  if (!open) return null;

  const selected = history.find((s) => s.id === selectedId) ?? history[0] ?? null;
  const previewText = selected
    ? extractPlainTextIndex(selected.title, selected.content).fullText.slice(0, 600)
    : '';

  return (
    <aside className="no-print nf-drawer-in w-80 shrink-0 h-screen border-l border-borderSubtle bg-sidebar flex flex-col z-30 select-none">
      {/* Header */}
      <div className="h-11 px-3.5 border-b border-borderSubtle flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 text-xs font-semibold text-textPrimary">
          <History className="w-3.5 h-3.5 text-textMuted" />
          <span>Page history</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Close history"
          className="p-1 rounded hover:bg-hover text-textMuted hover:text-textPrimary transition"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Snapshot list */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2 text-xs">
        <div className="px-2.5 py-2 rounded-lg border border-borderSubtle/60 bg-canvas/50 text-[11px] text-textSecondary">
          <div className="font-medium text-textPrimary truncate">
            Current: {currentTitle || 'Untitled'}
          </div>
          <div className="text-textMuted mt-0.5">
            {currentWordCount} words · {history.length} saved snapshot{history.length === 1 ? '' : 's'}
          </div>
        </div>

        {history.length === 0 ? (
          <div className="py-10 text-center text-xs text-textMuted">
            No version snapshots yet. Snapshots are captured automatically as you edit.
          </div>
        ) : (
          history.map((snap, idx) => {
            const isSelected = selected?.id === snap.id;
            const prev = history[idx + 1];
            const wordDelta = prev ? snap.wordCount - prev.wordCount : snap.wordCount;
            const deltaLabel =
              wordDelta > 0 ? `+${wordDelta}w` : wordDelta < 0 ? `${wordDelta}w` : '0w';
            return (
              <button
                key={snap.id}
                type="button"
                onClick={() => setSelectedId(snap.id)}
                className={`w-full text-left p-2.5 rounded-lg border transition space-y-1 ${
                  isSelected
                    ? 'border-accent bg-hover/80'
                    : 'border-borderSubtle bg-canvas/40 hover:bg-hover/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-textPrimary truncate">
                    {snap.title || 'Untitled'}
                  </span>
                  <span className="text-[10px] font-mono text-textMuted shrink-0">
                    {deltaLabel}
                  </span>
                </div>
                <div className="text-[10px] text-textMuted">
                  {formatSnapshotTime(snap.savedAt)} · {snap.wordCount} words
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Selected snapshot preview & Restore action */}
      {selected && (
        <div className="p-3 border-t border-borderSubtle bg-canvas/60 space-y-2.5 shrink-0">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-textMuted">
            Snapshot Preview
          </div>
          <div className="max-h-32 overflow-y-auto rounded-md border border-borderSubtle bg-elevated p-2 text-[11px] text-textSecondary whitespace-pre-wrap select-text">
            {previewText || '(Empty page)'}
          </div>
          <button
            type="button"
            onClick={() => onRestoreSnapshot(selected)}
            className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-md bg-accent text-white text-xs font-medium hover:opacity-90 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restore this version</span>
          </button>
        </div>
      )}
    </aside>
  );
};
