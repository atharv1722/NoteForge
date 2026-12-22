import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, LayoutTemplate, Plus, Search } from 'lucide-react';
import type { TreeNodeMeta } from '../../../shared/types';
import { PageIconView } from '../Common/PageIconView';

export const NewTabPicker: React.FC<{
  treeNodes: TreeNodeMeta[];
  onOpenPage: (pageId: string) => void;
  onCreatePage: (initialTitle?: string) => void;
  onOpenTemplates?: () => void;
}> = ({ treeNodes, onOpenPage, onCreatePage, onOpenTemplates }) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const activePages = useMemo(
    () =>
      treeNodes
        .filter((n) => !n.isTrashed)
        .sort((a, b) =>
          (b.lastOpenedAt || b.updatedAt).localeCompare(
            a.lastOpenedAt || a.updatedAt
          )
        ),
    [treeNodes]
  );

  const nodeMap = useMemo(
    () => new Map(activePages.map((n) => [n.id, n])),
    [activePages]
  );

  const buildTrail = (nodeId: string): string[] => {
    const trail: string[] = [];
    let cursor = nodeMap.get(nodeId)?.parentId ?? null;
    let guard = 0;
    while (cursor && guard < 16) {
      const parent = nodeMap.get(cursor);
      if (!parent) break;
      trail.unshift(parent.title || 'Untitled');
      cursor = parent.parentId;
      guard++;
    }
    return trail;
  };

  const q = query.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      activePages
        .filter((p) => !q || (p.title || 'Untitled').toLowerCase().includes(q))
        .slice(0, 14),
    [activePages, q]
  );

  const totalOptions = 1 + filtered.length; // Row 0 = "+ New page"

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const executeSelection = (idx: number) => {
    if (idx === 0) {
      onCreatePage(query.trim());
    } else {
      const target = filtered[idx - 1];
      if (target) onOpenPage(target.id);
    }
  };

  return (
    <div className="flex-1 flex flex-col items-center pt-20 sm:pt-28 px-6 select-none">
      <div className="w-full max-w-[520px]">
        <div className="relative mb-3">
          <Search className="w-4 h-4 text-textMuted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((prev) => (prev + 1) % totalOptions);
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex(
                  (prev) => (prev - 1 + totalOptions) % totalOptions
                );
              } else if (e.key === 'Enter') {
                e.preventDefault();
                executeSelection(selectedIndex);
              }
            }}
            placeholder="Search pages or type a title..."
            className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-elevated border border-borderSubtle text-sm text-textPrimary placeholder:text-textSecondary focus:outline-none focus:border-accent transition"
          />
        </div>

        <div className="rounded-lg border border-borderSubtle bg-elevated/60 overflow-hidden divide-y divide-borderSubtle/60">
          {/* + New page action */}
          <button
            type="button"
            onMouseEnter={() => setSelectedIndex(0)}
            onClick={() => onCreatePage(query.trim())}
            className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-xs transition ${
              selectedIndex === 0
                ? 'bg-hover text-textPrimary font-medium'
                : 'text-textSecondary hover:bg-hover hover:text-textPrimary'
            }`}
          >
            <Plus className="w-4 h-4 text-accent shrink-0" />
            <span className="truncate">
              {query.trim() ? `New page "${query.trim()}"` : 'New page'}
            </span>
          </button>

          {onOpenTemplates && !q && (
            <button
              type="button"
              onClick={onOpenTemplates}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-xs text-textSecondary hover:bg-hover hover:text-textPrimary transition"
            >
              <LayoutTemplate className="w-4 h-4 text-textMuted shrink-0" />
              <span>Browse templates</span>
            </button>
          )}

          {/* Existing pages */}
          {filtered.length > 0 && (
            <div className="py-1 max-h-[340px] overflow-y-auto">
              <div className="px-3.5 py-1 text-[11px] text-textMuted">
                {q ? 'Matching pages' : 'Recent pages'}
              </div>
              {filtered.map((page, idx) => {
                const optionIdx = idx + 1;
                const isSelected = selectedIndex === optionIdx;
                const trail = buildTrail(page.id);
                return (
                  <button
                    key={page.id}
                    type="button"
                    onMouseEnter={() => setSelectedIndex(optionIdx)}
                    onClick={() => onOpenPage(page.id)}
                    className={`w-full flex items-center justify-between gap-3 px-3.5 py-2 text-left text-xs transition ${
                      isSelected
                        ? 'bg-hover text-textPrimary'
                        : 'text-textPrimary hover:bg-hover/60'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PageIconView
                        icon={page.icon}
                        size="sm"
                        className="text-textMuted"
                      />
                      <span className="truncate font-medium">
                        {page.title || 'Untitled'}
                      </span>
                    </div>

                    {trail.length > 0 && (
                      <div className="flex items-center gap-1 text-[11px] text-textMuted shrink-0 max-w-[180px] truncate">
                        {trail.map((crumb, cIdx) => (
                          <React.Fragment key={cIdx}>
                            {cIdx > 0 && <ChevronRight className="w-2.5 h-2.5 shrink-0" />}
                            <span className="truncate">{crumb}</span>
                          </React.Fragment>
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
