import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  FileCode2,
  FileText,
  Loader2,
  Maximize2,
  Minimize2,
  Moon,
  PanelLeft,
  Search,
  Sun,
} from 'lucide-react';
import type { TreeNodeMeta } from '../../../shared/types';
import { getPrintPageUrl } from '../../api/client';
import { PageIconView } from '../Common/PageIconView';

export type SaveStatus = 'saved' | 'saving' | 'error';

export const TopBar: React.FC<{
  activePageId: string | null;
  treeNodes: TreeNodeMeta[];
  sidebarCollapsed: boolean;
  focusMode: boolean;
  theme: 'dark' | 'light';
  saveStatus: SaveStatus;
  exportingPdf: boolean;
  onToggleSidebar: () => void;
  onToggleFocusMode: () => void;
  onToggleTheme: () => void;
  onNavigatePage: (pageId: string) => void;
  onOpenSearch: () => void;
  onExportPdf: () => void;
  onExportMarkdown: () => void;
}> = ({
  activePageId,
  treeNodes,
  sidebarCollapsed,
  focusMode,
  theme,
  saveStatus,
  exportingPdf,
  onToggleSidebar,
  onToggleFocusMode,
  onToggleTheme,
  onNavigatePage,
  onOpenSearch,
  onExportPdf,
  onExportMarkdown,
}) => {
  const [exportOpen, setExportOpen] = useState(false);
  const exportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!exportOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [exportOpen]);

  // Build Breadcrumb chain from root ancestor -> active page
  const breadcrumbs: TreeNodeMeta[] = [];
  if (activePageId) {
    const map = new Map(treeNodes.map((n) => [n.id, n]));
    let cursor = map.get(activePageId) ?? null;
    let guard = 0;
    while (cursor && guard < 24) {
      breadcrumbs.unshift(cursor);
      cursor = cursor.parentId ? map.get(cursor.parentId) ?? null : null;
      guard++;
    }
  }

  if (focusMode) {
    return (
      <div className="no-print fixed top-3 right-4 z-40 flex items-center gap-2 opacity-40 hover:opacity-100 transition-opacity">
        {saveStatus === 'saving' && (
          <span className="text-[11px] text-textMuted">Saving...</span>
        )}
        <button
          type="button"
          onClick={onToggleFocusMode}
          title="Exit Focus Mode (Ctrl+Shift+F)"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-elevated border border-borderSubtle text-xs text-textSecondary hover:text-textPrimary hover:bg-hover transition"
        >
          <Minimize2 className="w-3.5 h-3.5" />
          <span>Exit Focus</span>
        </button>
      </div>
    );
  }

  return (
    <header className="no-print sticky top-0 z-30 h-12 px-3 sm:px-4 bg-canvas/85 backdrop-blur-md border-b border-borderSubtle flex items-center justify-between gap-3 select-none">
      {/* Left: Sidebar Toggle + Breadcrumb Trail */}
      <div className="flex items-center gap-1.5 min-w-0">
        {sidebarCollapsed && (
          <button
            type="button"
            onClick={onToggleSidebar}
            title="Show Sidebar (Ctrl+\)"
            className="p-1.5 rounded-lg text-textSecondary hover:text-textPrimary hover:bg-hover transition shrink-0"
          >
            <PanelLeft className="w-4 h-4" />
          </button>
        )}

        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1 min-w-0 overflow-hidden text-xs"
        >
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <React.Fragment key={crumb.id}>
                {idx > 0 && (
                  <ChevronRight className="w-3.5 h-3.5 text-textMuted shrink-0" />
                )}
                <button
                  type="button"
                  onClick={() => onNavigatePage(crumb.id)}
                  className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md truncate transition max-w-[180px] sm:max-w-[240px] ${
                    isLast
                      ? 'text-textPrimary font-medium hover:bg-hover'
                      : 'text-textSecondary hover:text-textPrimary hover:bg-hover'
                  }`}
                >
                  <PageIconView
                    icon={crumb.icon}
                    size="sm"
                    className="text-accent"
                  />
                  <span className="truncate">{crumb.title || 'Untitled'}</span>
                </button>
              </React.Fragment>
            );
          })}
        </nav>
      </div>

      {/* Right: Transient Saving text + quiet ghost controls */}
      <div className="flex items-center gap-1 shrink-0">
        {saveStatus === 'saving' && (
          <span className="text-[11px] text-textMuted px-1.5">Saving...</span>
        )}
        {saveStatus === 'error' && (
          <span className="text-[11px] text-rose-400 px-1.5">Save error</span>
        )}

        {/* Quick Search Button */}
        <button
          type="button"
          onClick={onOpenSearch}
          title="Quick Find (Ctrl+K)"
          className="p-1.5 rounded-md text-textSecondary hover:text-textPrimary hover:bg-hover transition"
        >
          <Search className="w-4 h-4" />
        </button>

        {/* Focus Mode Toggle */}
        <button
          type="button"
          onClick={onToggleFocusMode}
          title="Focus Mode (Ctrl+Shift+F)"
          className="p-1.5 rounded-md text-textSecondary hover:text-textPrimary hover:bg-hover transition"
        >
          <Maximize2 className="w-4 h-4" />
        </button>

        {/* Dark / Light Theme Toggle */}
        <button
          type="button"
          onClick={onToggleTheme}
          title="Switch theme"
          className="p-1.5 rounded-md text-textSecondary hover:text-textPrimary hover:bg-hover transition"
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4" />
          ) : (
            <Moon className="w-4 h-4" />
          )}
        </button>

        {/* Quiet Ghost Export Menu */}
        <div className="relative" ref={exportRef}>
          <button
            type="button"
            disabled={!activePageId || exportingPdf}
            onClick={() => setExportOpen((prev) => !prev)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-textSecondary hover:text-textPrimary hover:bg-hover disabled:opacity-40 transition"
          >
            {exportingPdf ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Exporting...</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                <span>Export</span>
                <ChevronDown className="w-3 h-3 opacity-70" />
              </>
            )}
          </button>

          {exportOpen && activePageId && (
            <div className="absolute right-0 top-full mt-2 z-50 w-72 rounded-xl bg-elevated border border-borderStrong shadow-2xl p-1.5 text-textPrimary">
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-textMuted">
                Export for Google NotebookLM
              </div>

              <button
                type="button"
                onClick={() => {
                  setExportOpen(false);
                  onExportPdf();
                }}
                className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-lg hover:bg-hover text-left transition"
              >
                <div className="w-8 h-8 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center shrink-0 mt-0.5">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-textPrimary">
                    Export Clean PDF (NotebookLM Ready)
                  </div>
                  <div className="text-[11px] text-textMuted leading-snug">
                    Vector text & KaTeX, light academic theme, all ▼ toggles auto-expanded
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setExportOpen(false);
                  onExportMarkdown();
                }}
                className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-lg hover:bg-hover text-left transition"
              >
                <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-500/30 text-sky-400 flex items-center justify-center shrink-0 mt-0.5">
                  <FileCode2 className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-textPrimary">
                    Export Clean Markdown (.md)
                  </div>
                  <div className="text-[11px] text-textMuted leading-snug">
                    Preserves headings, fenced code, $LaTeX$, tables & relative ./assets
                  </div>
                </div>
              </button>

              <div className="my-1 border-t border-borderSubtle" />

              <a
                href={getPrintPageUrl(activePageId)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setExportOpen(false)}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-hover text-xs text-textSecondary hover:text-textPrimary transition"
              >
                <span>Open Print View ({activePageId.slice(0, 10)})</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
