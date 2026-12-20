import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight, Plus, Search, X } from 'lucide-react';
import type { SearchResultItem } from '../../../shared/types';
import { storage } from '../../storage';
import { PageIconView } from '../Common/PageIconView';

export const QuickFindModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onSelectPage: (pageId: string, options?: { newTab?: boolean }) => void;
  onCreatePageWithTitle: (title: string, options?: { newTab?: boolean }) => void;
}> = ({ open, onClose, onSelectPage, onCreatePageWithTitle }) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIndex(0);
    setTimeout(() => inputRef.current?.focus(), 10);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await storage.search(query);
        if (!cancelled) {
          setResults(res);
          setSelectedIndex(0);
        }
      } catch (err) {
        console.error('Quick Find failed:', err);
      }
    }, 60);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, query]);

  if (!open) return null;

  const trimmedQuery = query.trim();
  const hasCreateOption = true;
  const totalCount = results.length + (hasCreateOption ? 1 : 0);

  const executeOption = (idx: number, newTab: boolean) => {
    if (idx < results.length) {
      const target = results[idx];
      if (target) {
        onClose();
        onSelectPage(target.pageId, { newTab });
      }
    } else {
      onClose();
      onCreatePageWithTitle(trimmedQuery, { newTab });
    }
  };

  return (
    <div
      onClick={onClose}
      className="no-print fixed inset-0 z-50 bg-black/50 flex items-start justify-center pt-[12vh] px-4 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-xl notion-popover overflow-hidden text-textPrimary"
      >
        <div className="flex items-center gap-2.5 px-3.5 py-3 border-b border-borderSubtle">
          <Search className="w-4 h-4 text-textMuted shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((prev) =>
                  totalCount > 0 ? (prev + 1) % totalCount : 0
                );
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((prev) =>
                  totalCount > 0 ? (prev - 1 + totalCount) % totalCount : 0
                );
              } else if (e.key === 'Enter') {
                e.preventDefault();
                executeOption(selectedIndex, e.ctrlKey || e.metaKey);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              }
            }}
            placeholder="Search pages and notes..."
            className="flex-1 bg-transparent text-sm text-textPrimary placeholder:text-textSecondary focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-hover text-textMuted hover:text-textPrimary transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-1.5 space-y-0.5">
          {results.length > 0 && (
            <div className="px-2.5 py-1 text-[11px] text-textMuted">
              {trimmedQuery ? 'Best matches' : 'Recent pages'}
            </div>
          )}

          {results.map((item, idx) => {
            const isSelected = idx === selectedIndex;
            return (
              <button
                key={item.pageId}
                type="button"
                onMouseEnter={() => setSelectedIndex(idx)}
                onClick={(e) =>
                  executeOption(idx, e.ctrlKey || e.metaKey)
                }
                onAuxClick={(e) => {
                  if (e.button === 1) {
                    e.preventDefault();
                    executeOption(idx, true);
                  }
                }}
                className={`w-full flex items-start justify-between gap-3 px-2.5 py-2 rounded-md text-left transition ${
                  isSelected ? 'bg-hover' : 'hover:bg-hover/60'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="mt-0.5 shrink-0">
                    <PageIconView
                      icon={item.icon}
                      size="sm"
                      className="text-textMuted"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 text-xs font-medium text-textPrimary truncate">
                      {item.breadcrumb.map((crumb, cIdx) => (
                        <React.Fragment key={cIdx}>
                          <span className="text-textMuted font-normal truncate max-w-[120px]">
                            {crumb}
                          </span>
                          <ChevronRight className="w-3 h-3 text-textMuted shrink-0" />
                        </React.Fragment>
                      ))}
                      <span className="truncate">
                        {item.title || 'Untitled'}
                      </span>
                    </div>
                    {item.snippet && (
                      <div className="text-[11px] text-textSecondary truncate mt-0.5">
                        {item.snippet}
                      </div>
                    )}
                  </div>
                </div>
              </button>
            );
          })}

          {/* Create "<query>" option */}
          <button
            type="button"
            onMouseEnter={() => setSelectedIndex(results.length)}
            onClick={(e) =>
              executeOption(results.length, e.ctrlKey || e.metaKey)
            }
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-left text-xs transition ${
              selectedIndex === results.length
                ? 'bg-hover text-textPrimary font-medium'
                : 'text-textSecondary hover:bg-hover/60 hover:text-textPrimary'
            }`}
          >
            <Plus className="w-3.5 h-3.5 text-accent shrink-0" />
            <span className="truncate">
              {trimmedQuery
                ? `Create "${trimmedQuery}"`
                : 'New blank page'}
            </span>
          </button>
        </div>

        <div className="px-3.5 py-2 border-t border-borderSubtle flex items-center justify-between text-[11px] text-textMuted">
          <span>↑↓ Select • Enter Open • Ctrl+Enter Open in new tab</span>
          <span>Esc</span>
        </div>
      </div>
    </div>
  );
};
