import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
  Clock,
  FileText,
  Filter,
  Loader2,
  Plus,
  Search,
  Terminal,
  X,
} from 'lucide-react';
import type { PageDocument, TreeNodeMeta } from '../../../shared/types';
import {
  localSearchIndex,
  type EnhancedSearchResult,
  type SearchSortMode,
} from '../../search/searchIndex';
import { PageIconView } from '../Common/PageIconView';

export interface PaletteCommand {
  id: string;
  label: string;
  description?: string;
  keywords?: string[];
  onRun: () => void;
}

const MATCH_TYPE_BADGE: Record<EnhancedSearchResult['matchType'], string> = {
  title: 'Title',
  heading: 'Heading',
  code: 'Code',
  math: 'Math',
  body: 'Body',
};

const HighlightedText: React.FC<{ text: string; query: string }> = ({
  text,
  query,
}) => {
  const q = query.trim();
  if (!q || !text) return <>{text}</>;
  const lowerText = text.toLowerCase();
  const lowerQ = q.toLowerCase();
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  let matchIdx = lowerText.indexOf(lowerQ, cursor);
  let keyCounter = 0;

  while (matchIdx !== -1) {
    if (matchIdx > cursor) {
      parts.push(
        <React.Fragment key={keyCounter++}>
          {text.slice(cursor, matchIdx)}
        </React.Fragment>
      );
    }
    parts.push(
      <mark
        key={keyCounter++}
        style={{
          backgroundColor: 'var(--notion-highlight-yellow)',
          color: 'var(--text-primary)',
        }}
        className="rounded-sm px-0.5 font-medium"
      >
        {text.slice(matchIdx, matchIdx + q.length)}
      </mark>
    );
    cursor = matchIdx + q.length;
    matchIdx = lowerText.indexOf(lowerQ, cursor);
  }

  if (cursor < text.length) {
    parts.push(
      <React.Fragment key={keyCounter++}>{text.slice(cursor)}</React.Fragment>
    );
  }

  return <>{parts}</>;
};

export const QuickFindModal: React.FC<{
  open: boolean;
  treeNodes: TreeNodeMeta[];
  activePageId?: string | null;
  activePage?: PageDocument | null;
  commands?: PaletteCommand[];
  onClose: () => void;
  onSelectPage: (pageId: string, options?: { newTab?: boolean }) => void;
  onCreatePageWithTitle: (title: string, options?: { newTab?: boolean }) => void;
}> = ({
  open,
  treeNodes,
  activePageId = null,
  activePage = null,
  commands = [],
  onClose,
  onSelectPage,
  onCreatePageWithTitle,
}) => {
  const [query, setQuery] = useState('');
  const [titleOnly, setTitleOnly] = useState(false);
  const [inCurrentPage, setInCurrentPage] = useState(false);
  const [sortBy, setSortBy] = useState<SearchSortMode>('relevance');
  const [indexing, setIndexing] = useState(false);
  const [indexVersion, setIndexVersion] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIndex(0);
    setTimeout(() => inputRef.current?.focus(), 10);

    let cancelled = false;
    setIndexing(true);
    void localSearchIndex
      .syncWithStorage(treeNodes, activePage)
      .then(() => {
        if (!cancelled) setIndexVersion((v) => v + 1);
      })
      .finally(() => {
        if (!cancelled) setIndexing(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, treeNodes, activePage]);

  useEffect(() => {
    if (!open) return;
    const onGlobalKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [open, onClose]);

  const isCommandMode = query.trimStart().startsWith('>');
  const commandQuery = isCommandMode
    ? query.trimStart().slice(1).trim().toLowerCase()
    : query.trim().toLowerCase();

  const matchingCommands = useMemo(() => {
    if (!open || commands.length === 0) return [];
    if (!isCommandMode && !commandQuery) return [];
    return commands.filter((cmd) => {
      if (!commandQuery) return true;
      const hay = [cmd.label, cmd.description ?? '', ...(cmd.keywords ?? [])]
        .join(' ')
        .toLowerCase();
      return hay.includes(commandQuery);
    });
  }, [open, commands, isCommandMode, commandQuery]);

  const results = useMemo(() => {
    if (!open || isCommandMode) return [];
    // indexVersion dependency triggers recompute after async storage sync completes
    void indexVersion;
    return localSearchIndex.query(query, {
      titleOnly,
      inCurrentPage,
      activePageId,
      sortBy,
    });
  }, [
    open,
    isCommandMode,
    query,
    titleOnly,
    inCurrentPage,
    activePageId,
    sortBy,
    indexVersion,
  ]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, titleOnly, inCurrentPage, sortBy]);

  if (!open) return null;

  const trimmedQuery = query.trim();
  const hasCreateOption = !inCurrentPage && !isCommandMode;
  const cmdCount = matchingCommands.length;
  const totalCount = cmdCount + results.length + (hasCreateOption ? 1 : 0);

  const executeOption = (idx: number, newTab: boolean) => {
    if (idx < cmdCount) {
      const cmd = matchingCommands[idx];
      if (cmd) {
        onClose();
        cmd.onRun();
      }
      return;
    }
    const pageIdx = idx - cmdCount;
    if (pageIdx < results.length) {
      const target = results[pageIdx];
      if (target) {
        onClose();
        onSelectPage(target.pageId, { newTab });
      }
    } else if (hasCreateOption) {
      onClose();
      onCreatePageWithTitle(trimmedQuery, { newTab });
    }
  };

  return (
    <div
      onClick={onClose}
      className="no-print fixed inset-0 z-50 bg-black/50 flex items-start justify-center pt-[10vh] px-4 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="nf-modal-in w-full max-w-2xl rounded-xl notion-popover overflow-hidden text-textPrimary"
      >
        {/* Search Input Row */}
        <div className="flex items-center gap-2.5 px-3.5 py-3 border-b border-borderSubtle">
          {indexing ? (
            <Loader2 className="w-4 h-4 text-accent animate-spin shrink-0" />
          ) : (
            <Search className="w-4 h-4 text-textMuted shrink-0" />
          )}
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
            placeholder={
              isCommandMode
                ? 'Type a command...'
                : inCurrentPage
                ? 'Search inside current page...'
                : 'Search notes, or type > for commands...'
            }
            className="flex-1 bg-transparent text-sm text-textPrimary placeholder:text-textSecondary focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="p-1 rounded hover:bg-hover text-textMuted hover:text-textPrimary transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filter Chips & Sort Bar */}
        <div className="flex items-center justify-between gap-2 flex-wrap px-3.5 py-2 border-b border-borderSubtle bg-elevated/35 text-[11px]">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Filter className="w-3 h-3 text-textMuted mr-0.5" />
            <button
              type="button"
              onClick={() => setTitleOnly((prev) => !prev)}
              className={`px-2 py-0.5 rounded-full border transition ${
                titleOnly
                  ? 'border-accent bg-accent/15 text-accent font-medium'
                  : 'border-borderSubtle text-textSecondary hover:text-textPrimary hover:bg-hover'
              }`}
            >
              Title only
            </button>
            <button
              type="button"
              disabled={!activePageId}
              onClick={() => setInCurrentPage((prev) => !prev)}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border transition disabled:opacity-40 disabled:pointer-events-none ${
                inCurrentPage
                  ? 'border-accent bg-accent/15 text-accent font-medium'
                  : 'border-borderSubtle text-textSecondary hover:text-textPrimary hover:bg-hover'
              }`}
            >
              <FileText className="w-3 h-3" />
              <span>In current page</span>
            </button>
          </div>

          <div className="flex items-center gap-1">
            <Clock className="w-3 h-3 text-textMuted mr-0.5" />
            {(
              [
                { id: 'relevance', label: 'Best' },
                { id: 'edited', label: 'Edited' },
                { id: 'created', label: 'Created' },
              ] as Array<{ id: SearchSortMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSortBy(opt.id)}
                className={`px-2 py-0.5 rounded transition ${
                  sortBy === opt.id
                    ? 'bg-hover text-textPrimary font-medium'
                    : 'text-textMuted hover:text-textPrimary'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Results */}
        <div className="max-h-[55vh] overflow-y-auto p-1.5 space-y-0.5">
          {matchingCommands.length > 0 && (
            <div className="mb-1">
              <div className="px-2.5 py-1 text-[11px] text-textMuted">
                Commands ({matchingCommands.length})
              </div>
              {matchingCommands.map((cmd, cIdx) => {
                const isSelected = cIdx === selectedIndex;
                return (
                  <button
                    key={cmd.id}
                    type="button"
                    data-palette-command={cmd.id}
                    onMouseEnter={() => setSelectedIndex(cIdx)}
                    onClick={() => executeOption(cIdx, false)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-left transition ${
                      isSelected ? 'bg-hover' : 'hover:bg-hover/60'
                    }`}
                  >
                    <Terminal className="w-3.5 h-3.5 text-accent shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-textPrimary truncate">
                        {cmd.label}
                      </div>
                      {cmd.description && (
                        <div className="text-[11px] text-textMuted truncate">
                          {cmd.description}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {isCommandMode && matchingCommands.length === 0 && (
            <div className="px-3 py-6 text-center text-xs text-textMuted">
              No matching commands
            </div>
          )}

          {results.length > 0 && (
            <div className="px-2.5 py-1 text-[11px] text-textMuted flex items-center justify-between">
              <span>
                {inCurrentPage
                  ? `Matches in current page (${results.length})`
                  : trimmedQuery
                  ? `Best matches (${results.length})`
                  : sortBy === 'created'
                  ? 'Recently created'
                  : 'Recent pages'}
              </span>
            </div>
          )}

          {!isCommandMode &&
            trimmedQuery &&
            results.length === 0 &&
            matchingCommands.length === 0 &&
            !indexing && (
              <div className="px-3 py-6 text-center text-xs text-textMuted">
                No matches found for &ldquo;{trimmedQuery}&rdquo;
                {titleOnly ? ' in page titles' : ''}
                {inCurrentPage ? ' on this page' : ''}.
              </div>
            )}

          {results.map((item, idx) => {
            const flatIdx = cmdCount + idx;
            const isSelected = flatIdx === selectedIndex;
            const dateLabel =
              sortBy === 'created' && item.createdAt
                ? new Date(item.createdAt).toLocaleDateString()
                : item.updatedAt
                ? new Date(item.updatedAt).toLocaleDateString()
                : '';

            return (
              <button
                key={item.key}
                type="button"
                data-search-result={item.pageId}
                onMouseEnter={() => setSelectedIndex(flatIdx)}
                onClick={(e) => executeOption(flatIdx, e.ctrlKey || e.metaKey)}
                onAuxClick={(e) => {
                  if (e.button === 1) {
                    e.preventDefault();
                    executeOption(flatIdx, true);
                  }
                }}
                className={`w-full flex items-start justify-between gap-3 px-2.5 py-2 rounded-md text-left transition ${
                  isSelected ? 'bg-hover' : 'hover:bg-hover/60'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <div className="mt-0.5 shrink-0">
                    <PageIconView
                      icon={item.icon}
                      size="sm"
                      className="text-textMuted"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-textPrimary min-w-0">
                      <div className="flex items-center gap-1 truncate min-w-0">
                        {item.breadcrumb.map((crumb, cIdx) => (
                          <React.Fragment key={cIdx}>
                            <span className="text-textMuted font-normal truncate max-w-[100px]">
                              {crumb}
                            </span>
                            <ChevronRight className="w-3 h-3 text-textMuted shrink-0" />
                          </React.Fragment>
                        ))}
                        <span className="truncate">
                          <HighlightedText
                            text={item.title || 'Untitled'}
                            query={trimmedQuery}
                          />
                        </span>
                      </div>

                      {trimmedQuery && (
                        <span className="px-1.5 py-0.2 rounded bg-canvas border border-borderSubtle text-[9px] font-medium text-textMuted shrink-0">
                          {MATCH_TYPE_BADGE[item.matchType]}
                        </span>
                      )}
                    </div>

                    {item.snippet && (
                      <div className="text-[11px] text-textSecondary line-clamp-2 mt-0.5 leading-snug">
                        <HighlightedText
                          text={item.snippet}
                          query={trimmedQuery}
                        />
                      </div>
                    )}
                  </div>
                </div>

                {dateLabel && (
                  <span className="text-[10px] text-textMuted shrink-0 mt-0.5">
                    {dateLabel}
                  </span>
                )}
              </button>
            );
          })}

          {hasCreateOption && (
            <button
              type="button"
              onMouseEnter={() => setSelectedIndex(cmdCount + results.length)}
              onClick={(e) =>
                executeOption(cmdCount + results.length, e.ctrlKey || e.metaKey)
              }
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-left text-xs transition ${
                selectedIndex === cmdCount + results.length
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
          )}
        </div>

        <div className="px-3.5 py-2 border-t border-borderSubtle flex items-center justify-between text-[11px] text-textMuted">
          <span>↑↓ Select • Enter Open • Ctrl+Enter New tab</span>
          <span>Esc</span>
        </div>
      </div>
    </div>
  );
};
