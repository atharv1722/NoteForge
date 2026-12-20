import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CornerUpLeft, FolderInput, Search, X } from 'lucide-react';
import type { TreeNodeMeta } from '../../../shared/types';
import { PageIconView } from '../Common/PageIconView';

export const MoveToModal: React.FC<{
  pageId: string | null;
  treeNodes: TreeNodeMeta[];
  onMoveTo: (pageId: string, newParentId: string | null) => void;
  onClose: () => void;
}> = ({ pageId, treeNodes, onMoveTo, onClose }) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!pageId) return;
    setQuery('');
    setTimeout(() => inputRef.current?.focus(), 10);
  }, [pageId]);

  const activeNodes = useMemo(
    () => treeNodes.filter((n) => !n.isTrashed),
    [treeNodes]
  );

  const movingNode = useMemo(
    () => activeNodes.find((n) => n.id === pageId) ?? null,
    [activeNodes, pageId]
  );

  // Exclude self and all descendants to prevent hierarchy cycles
  const invalidTargetIds = useMemo(() => {
    if (!pageId) return new Set<string>();
    const set = new Set<string>([pageId]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const n of activeNodes) {
        if (n.parentId && set.has(n.parentId) && !set.has(n.id)) {
          set.add(n.id);
          changed = true;
        }
      }
    }
    return set;
  }, [activeNodes, pageId]);

  const candidateParents = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeNodes.filter(
      (n) =>
        !invalidTargetIds.has(n.id) &&
        (!q || (n.title || 'Untitled').toLowerCase().includes(q))
    );
  }, [activeNodes, invalidTargetIds, query]);

  if (!pageId || !movingNode) return null;

  return (
    <div
      onClick={onClose}
      className="no-print fixed inset-0 z-50 bg-black/50 flex items-start justify-center pt-[14vh] px-4 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl notion-popover overflow-hidden text-textPrimary"
      >
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-borderSubtle">
          <div className="flex items-center gap-2 text-xs font-medium text-textSecondary truncate">
            <FolderInput className="w-3.5 h-3.5 text-textMuted shrink-0" />
            <span className="truncate">
              Move "{movingNode.title || 'Untitled'}" to...
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-hover text-textMuted hover:text-textPrimary transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="p-2 border-b border-borderSubtle">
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
              placeholder="Move page to..."
              className="w-full pl-8 pr-3 py-1.5 rounded-md bg-canvas border border-borderSubtle text-xs text-textPrimary placeholder:text-textSecondary focus:outline-none focus:border-accent"
            />
          </div>
        </div>

        <div className="max-h-64 overflow-y-auto p-1.5 space-y-0.5">
          {movingNode.parentId !== null && (
            <button
              type="button"
              onClick={() => {
                onMoveTo(pageId, null);
                onClose();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-md text-xs text-textPrimary hover:bg-hover text-left transition"
            >
              <CornerUpLeft className="w-3.5 h-3.5 text-textMuted shrink-0" />
              <span>Private (Top-level pages)</span>
            </button>
          )}

          {candidateParents.map((candidate) => {
            const isCurrentParent = movingNode.parentId === candidate.id;
            return (
              <button
                key={candidate.id}
                type="button"
                disabled={isCurrentParent}
                onClick={() => {
                  onMoveTo(pageId, candidate.id);
                  onClose();
                }}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-xs text-left transition ${
                  isCurrentParent
                    ? 'opacity-45 cursor-default'
                    : 'text-textPrimary hover:bg-hover'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <PageIconView
                    icon={candidate.icon}
                    size="sm"
                    className="text-textMuted"
                  />
                  <span className="truncate">
                    {candidate.title || 'Untitled'}
                  </span>
                </div>
                {isCurrentParent && (
                  <span className="text-[10px] text-textMuted shrink-0">
                    Current parent
                  </span>
                )}
              </button>
            );
          })}

          {candidateParents.length === 0 && movingNode.parentId === null && (
            <div className="py-6 text-center text-xs text-textMuted">
              No destination pages available
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
