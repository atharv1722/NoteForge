import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, Search, Trash2, X } from 'lucide-react';
import type { TreeNodeMeta } from '../../../shared/types';
import { PageIconView } from '../Common/PageIconView';

export const TrashModal: React.FC<{
  open: boolean;
  treeNodes: TreeNodeMeta[];
  onRestorePage: (pageId: string) => void;
  onPermanentDeletePage: (pageId: string) => void;
  onEmptyTrash: () => void;
  onClose: () => void;
}> = ({
  open,
  treeNodes,
  onRestorePage,
  onPermanentDeletePage,
  onEmptyTrash,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setConfirmDeleteId(null);
    setConfirmEmpty(false);
    setTimeout(() => inputRef.current?.focus(), 10);
  }, [open]);

  const nodeMap = useMemo(
    () => new Map(treeNodes.map((n) => [n.id, n])),
    [treeNodes]
  );

  const trashedNodes = useMemo(
    () =>
      treeNodes
        .filter((n) => n.isTrashed)
        .sort((a, b) =>
          (b.trashedAt || b.updatedAt).localeCompare(
            a.trashedAt || a.updatedAt
          )
        ),
    [treeNodes]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return trashedNodes.filter(
      (n) => !q || (n.title || 'Untitled').toLowerCase().includes(q)
    );
  }, [trashedNodes, query]);

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="no-print fixed inset-0 z-50 bg-black/50 flex items-start justify-center pt-[13vh] px-4 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-xl notion-popover overflow-hidden text-textPrimary"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-borderSubtle">
          <div className="flex items-center gap-2 text-xs font-medium text-textPrimary">
            <Trash2 className="w-4 h-4 text-textMuted" />
            <span>Trash</span>
            {trashedNodes.length > 0 && (
              <span className="text-textMuted">({trashedNodes.length})</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {trashedNodes.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (!confirmEmpty) {
                    setConfirmEmpty(true);
                  } else {
                    setConfirmEmpty(false);
                    onEmptyTrash();
                  }
                }}
                className={`px-2 py-1 rounded text-[11px] font-medium transition ${
                  confirmEmpty
                    ? 'bg-red-600 text-white'
                    : 'text-textSecondary hover:text-red-400 hover:bg-hover'
                }`}
              >
                {confirmEmpty ? 'Confirm empty trash' : 'Empty trash'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded hover:bg-hover text-textMuted hover:text-textPrimary transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-2.5 border-b border-borderSubtle">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-textMuted absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') onClose();
              }}
              placeholder="Search pages in Trash..."
              className="w-full pl-8 pr-3 py-1.5 rounded-md bg-canvas border border-borderSubtle text-xs text-textPrimary placeholder:text-textSecondary focus:outline-none focus:border-accent"
            />
          </div>
        </div>

        <div className="max-h-80 overflow-y-auto p-1.5 space-y-0.5">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-xs text-textMuted">
              {trashedNodes.length === 0
                ? 'No pages in Trash'
                : 'No matching pages in Trash'}
            </div>
          ) : (
            filtered.map((item) => {
              const parentTitle = item.parentId
                ? nodeMap.get(item.parentId)?.title || 'Untitled'
                : null;

              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 px-2.5 py-2 rounded-md hover:bg-hover text-xs transition"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PageIconView
                      icon={item.icon}
                      size="sm"
                      className="text-textMuted"
                    />
                    <div className="min-w-0">
                      <div className="text-textPrimary truncate font-medium">
                        {item.title || 'Untitled'}
                      </div>
                      {parentTitle && (
                        <div className="text-[11px] text-textMuted truncate">
                          in {parentTitle}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      title="Restore page"
                      onClick={() => onRestorePage(item.id)}
                      className="p-1.5 rounded hover:bg-active text-textSecondary hover:text-textPrimary transition"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Delete permanently"
                      onClick={() => {
                        if (confirmDeleteId === item.id) {
                          setConfirmDeleteId(null);
                          onPermanentDeletePage(item.id);
                        } else {
                          setConfirmDeleteId(item.id);
                        }
                      }}
                      className={`px-2 py-1 rounded text-[11px] transition ${
                        confirmDeleteId === item.id
                          ? 'bg-red-600 text-white font-medium'
                          : 'text-textMuted hover:text-red-400 hover:bg-active'
                      }`}
                    >
                      {confirmDeleteId === item.id ? 'Confirm' : 'Delete'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
