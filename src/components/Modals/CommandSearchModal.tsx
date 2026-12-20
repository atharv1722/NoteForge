import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  ChevronRight,
  Code2,
  FileCode2,
  FilePlus2,
  FileText,
  Heading,
  Maximize2,
  Search,
  Sigma,
  SunMoon,
  X,
} from 'lucide-react';
import type { SearchMatchCategory, SearchResultItem } from '../../../shared/types';
import { apiClient } from '../../api/client';
import { PageIconView } from '../Common/PageIconView';

interface QuickAction {
  id: string;
  label: string;
  hint: string;
  icon: React.FC<{ className?: string }>;
  run: () => void;
}

const MATCH_BADGES: Record<
  SearchMatchCategory,
  { label: string; className: string; Icon: React.FC<{ className?: string }> }
> = {
  title: {
    label: 'Title',
    className: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
    Icon: FileText,
  },
  heading: {
    label: 'Heading',
    className: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
    Icon: Heading,
  },
  code: {
    label: 'Code',
    className: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    Icon: Code2,
  },
  math: {
    label: 'KaTeX',
    className: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    Icon: Sigma,
  },
  body: {
    label: 'Note',
    className: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
    Icon: FileText,
  },
};

export const CommandSearchModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onSelectPage: (pageId: string) => void;
  onCreateRootPage: () => void;
  onExportPdf: () => void;
  onExportMarkdown: () => void;
  onToggleTheme: () => void;
  onToggleFocusMode: () => void;
  onDownloadBackup: () => void;
}> = ({
  open,
  onClose,
  onSelectPage,
  onCreateRootPage,
  onExportPdf,
  onExportMarkdown,
  onToggleTheme,
  onToggleFocusMode,
  onDownloadBackup,
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const quickActions: QuickAction[] = [
    {
      id: 'new-page',
      label: 'Create New Root Notebook',
      hint: 'Add a fresh lecture notebook',
      icon: FilePlus2,
      run: () => {
        onClose();
        onCreateRootPage();
      },
    },
    {
      id: 'export-pdf',
      label: 'Export Current Page as Vector PDF (NotebookLM)',
      hint: 'Auto-expands toggles & renders light academic print layout',
      icon: FileText,
      run: () => {
        onClose();
        onExportPdf();
      },
    },
    {
      id: 'export-md',
      label: 'Export Current Page as Clean Markdown (.md)',
      hint: 'Download GFM + LaTeX Markdown file',
      icon: FileCode2,
      run: () => {
        onClose();
        onExportMarkdown();
      },
    },
    {
      id: 'toggle-theme',
      label: 'Toggle OLED Dark / Academic Light Theme',
      hint: 'Switch workspace color palette',
      icon: SunMoon,
      run: () => {
        onClose();
        onToggleTheme();
      },
    },
    {
      id: 'focus-mode',
      label: 'Toggle Distraction-Free Focus Mode',
      hint: 'Ctrl+Shift+F',
      icon: Maximize2,
      run: () => {
        onClose();
        onToggleFocusMode();
      },
    },
    {
      id: 'backup-zip',
      label: 'Download Full Semester Backup (.zip)',
      hint: 'Streams ./workspace_data/ archive',
      icon: Archive,
      run: () => {
        onClose();
        onDownloadBackup();
      },
    },
  ];

  const filteredActions = quickActions.filter(
    (a) =>
      !query.trim() ||
      a.label.toLowerCase().includes(query.trim().toLowerCase())
  );

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIndex(0);
    setTimeout(() => inputRef.current?.focus(), 15);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await apiClient.search(query);
        if (!cancelled) {
          setResults(res);
          setSelectedIndex(0);
        }
      } catch (err) {
        console.error('Search failed:', err);
      }
    }, 80);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, query]);

  if (!open) return null;

  const totalCount = results.length + filteredActions.length;

  const triggerSelected = (index: number) => {
    if (index < results.length) {
      const target = results[index];
      if (target) {
        onClose();
        onSelectPage(target.pageId);
      }
    } else {
      const action = filteredActions[index - results.length];
      action?.run();
    }
  };

  return (
    <div
      onClick={onClose}
      className="no-print fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-start justify-center pt-[11vh] px-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl bg-elevated border border-borderStrong shadow-2xl overflow-hidden text-textPrimary"
      >
        {/* Search Input Header */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-borderSubtle">
          <Search className="w-4 h-4 text-accent shrink-0" />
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
                triggerSelected(selectedIndex);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              }
            }}
            placeholder="Search page titles, headings, C/MATLAB/C++ code, KaTeX formulas, or run commands..."
            className="flex-1 bg-transparent text-sm text-textPrimary placeholder:text-textMuted focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-textMuted hover:text-textPrimary hover:bg-hover transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results & Commands List */}
        <div className="max-h-[60vh] overflow-y-auto p-2 space-y-2">
          {results.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-textMuted">
                {query.trim() ? 'Full-Text Notebook Matches' : 'Recent Pages'}
              </div>
              {results.map((item, idx) => {
                const isSelected = idx === selectedIndex;
                const badge = MATCH_BADGES[item.matchType] ?? MATCH_BADGES.body;
                return (
                  <button
                    key={item.pageId}
                    type="button"
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => triggerSelected(idx)}
                    className={`w-full flex items-start justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition ${
                      isSelected ? 'bg-accent/15' : 'hover:bg-hover'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="mt-0.5 w-7 h-7 rounded-lg bg-canvas border border-borderSubtle flex items-center justify-center shrink-0">
                        <PageIconView
                          icon={item.icon}
                          size="sm"
                          className="text-accent"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-textPrimary truncate">
                          {item.breadcrumb.map((crumb, cIdx) => (
                            <React.Fragment key={cIdx}>
                              <span className="text-textMuted font-normal truncate max-w-[130px]">
                                {crumb}
                              </span>
                              <ChevronRight className="w-3 h-3 text-textMuted shrink-0" />
                            </React.Fragment>
                          ))}
                          <span className="truncate">{item.title}</span>
                        </div>
                        {item.snippet && (
                          <div className="text-[11.5px] text-textSecondary truncate mt-0.5 font-mono">
                            {item.snippet}
                          </div>
                        )}
                      </div>
                    </div>

                    {query.trim() && (
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-medium shrink-0 ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {filteredActions.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-textMuted">
                Quick Commands
              </div>
              {filteredActions.map((act, aIdx) => {
                const globalIdx = results.length + aIdx;
                const isSelected = globalIdx === selectedIndex;
                const IconComp = act.icon;
                return (
                  <button
                    key={act.id}
                    type="button"
                    onMouseEnter={() => setSelectedIndex(globalIdx)}
                    onClick={() => triggerSelected(globalIdx)}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-left transition ${
                      isSelected ? 'bg-accent/15' : 'hover:bg-hover'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <IconComp className="w-4 h-4 text-accent" />
                      <span className="text-xs font-medium text-textPrimary">
                        {act.label}
                      </span>
                    </div>
                    <span className="text-[11px] text-textMuted">{act.hint}</span>
                  </button>
                );
              })}
            </div>
          )}

          {totalCount === 0 && (
            <div className="py-10 text-center text-xs text-textMuted">
              No matching notes, formulas, code blocks, or commands for "{query}"
            </div>
          )}
        </div>

        <div className="px-4 py-2 border-t border-borderSubtle bg-canvas/50 flex items-center justify-between text-[11px] text-textMuted">
          <span>↑↓ Navigate • Enter Open • Esc Close</span>
          <span>100% Local Index (./workspace_data/)</span>
        </div>
      </div>
    </div>
  );
};
