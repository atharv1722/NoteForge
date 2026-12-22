import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  ExternalLink,
  FileArchive,
  FileCode2,
  FileText,
  Loader2,
  Lock,
  MessageSquare,
  Minimize2,
  MoreHorizontal,
  Star,
} from 'lucide-react';
import type { PagePreferences, TreeNodeMeta } from '../../../shared/types';
import { storage } from '../../storage';
import { PageIconView } from '../Common/PageIconView';
import { PageSettingsMenu } from './PageSettingsMenu';

export type SaveStatus = 'saved' | 'saving' | 'error';

export const TopBar: React.FC<{
  activePageId: string | null;
  treeNodes: TreeNodeMeta[];
  prefs: PagePreferences;
  isFavorite: boolean;
  updatedAt: string;
  wordCount: number;
  charCount: number;
  readingTimeMinutes: number;
  canGoBack: boolean;
  canGoForward: boolean;
  focusMode: boolean;
  saveStatus: SaveStatus;
  statusMessage?: string | null;
  scrollContainerRef?: React.RefObject<HTMLDivElement>;
  exportingPdf: boolean;
  commentCount?: number;
  commentsOpen?: boolean;
  focusTimerSlot?: React.ReactNode;
  onGoBack: () => void;
  onGoForward: () => void;
  onNavigatePage: (pageId: string, options?: { newTab?: boolean }) => void;
  onToggleFavorite: () => void;
  onToggleComments: () => void;
  onUpdatePrefs: (patch: Partial<PagePreferences>) => void;
  onDuplicatePage: () => void;
  onMoveToPage: () => void;
  onSaveAsTemplate: () => void;
  onOpenHistory: () => void;
  onOpenFlashcards?: () => void;
  onDeletePage: () => void;
  onToggleFocusMode: () => void;
  onExportPdf: () => void;
  onExportMarkdown: () => void;
  onExportZip: () => void;
}> = ({
  activePageId,
  treeNodes,
  prefs,
  isFavorite,
  updatedAt,
  wordCount,
  charCount,
  readingTimeMinutes,
  canGoBack,
  canGoForward,
  focusMode,
  saveStatus,
  statusMessage = null,
  scrollContainerRef,
  exportingPdf,
  commentCount = 0,
  commentsOpen = false,
  focusTimerSlot,
  onGoBack,
  onGoForward,
  onNavigatePage,
  onToggleFavorite,
  onToggleComments,
  onUpdatePrefs,
  onDuplicatePage,
  onMoveToPage,
  onSaveAsTemplate,
  onOpenHistory,
  onOpenFlashcards,
  onDeletePage,
  onToggleFocusMode,
  onExportPdf,
  onExportMarkdown,
  onExportZip,
}) => {
  const [exportOpen, setExportOpen] = useState(false);
  const [exportMenuPos, setExportMenuPos] = useState<{ top: number; left: number } | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [showSavedChip, setShowSavedChip] = useState(false);
  const [readProgress, setReadProgress] = useState(0);
  const prevSaveStatusRef = useRef<SaveStatus>(saveStatus);
  const exportBtnRef = useRef<HTMLButtonElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  // Dynamic Island "Saved ✓" transient morph after saving completes
  useEffect(() => {
    if (prevSaveStatusRef.current === 'saving' && saveStatus === 'saved') {
      setShowSavedChip(true);
      const t = window.setTimeout(() => setShowSavedChip(false), 1800);
      prevSaveStatusRef.current = saveStatus;
      return () => window.clearTimeout(t);
    }
    prevSaveStatusRef.current = saveStatus;
  }, [saveStatus]);

  // Whisper-thin 1.5px reading progress bar (GPU scaleX via rAF)
  useEffect(() => {
    const el = scrollContainerRef?.current;
    if (!el || !activePageId) {
      setReadProgress(0);
      return;
    }
    let raf = 0;
    const update = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const max = el.scrollHeight - el.clientHeight;
        setReadProgress(max > 40 ? Math.min(1, Math.max(0, el.scrollTop / max)) : 0);
      });
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [scrollContainerRef, activePageId]);

  useEffect(() => {
    if (!exportOpen) return;
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(target) &&
        !(exportBtnRef.current && exportBtnRef.current.contains(target))
      ) {
        setExportOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportOpen(false);
    };
    const onResize = () => setExportOpen(false);
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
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
      <div className="no-print fixed top-3 right-4 z-40 flex items-center gap-2 opacity-35 hover:opacity-100 transition-opacity">
        {saveStatus === 'saving' && (
          <span className="text-[11px] text-textMuted">Saving...</span>
        )}
        <button
          type="button"
          onClick={onToggleFocusMode}
          title="Exit Focus Mode (Ctrl+Shift+F)"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md notion-popover text-xs text-textSecondary hover:text-textPrimary transition"
        >
          <Minimize2 className="w-3.5 h-3.5" />
          <span>Exit Focus</span>
        </button>
      </div>
    );
  }

  return (
    <header className="no-print relative h-11 px-3 bg-canvas flex items-center justify-between gap-3 select-none shrink-0 border-b border-borderSubtle/40">
      {/* Whisper-thin 1.5px Reading Progress Bar */}
      {activePageId && readProgress > 0 && (
        <div
          aria-hidden="true"
          style={{
            transform: `scaleX(${readProgress})`,
            transformOrigin: '0% 50%',
          }}
          className="pointer-events-none absolute left-0 right-0 bottom-0 h-[1.5px] bg-accent/80 transition-transform duration-75"
        />
      )}

      {/* Left: History Back/Forward + Breadcrumbs + Locked Pill */}
      <div className="flex items-center gap-1 min-w-0">
        <div className="flex items-center gap-0.5 mr-1 shrink-0">
          <button
            type="button"
            disabled={!canGoBack}
            onClick={onGoBack}
            title="Go back (Alt+←)"
            aria-label="Go back"
            className="p-1 rounded-md text-textSecondary hover:text-textPrimary hover:bg-hover disabled:opacity-30 disabled:pointer-events-none transition"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={!canGoForward}
            onClick={onGoForward}
            title="Go forward (Alt+→)"
            aria-label="Go forward"
            className="p-1 rounded-md text-textSecondary hover:text-textPrimary hover:bg-hover disabled:opacity-30 disabled:pointer-events-none transition"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-0.5 min-w-0 overflow-hidden text-xs"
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
                  onClick={(e) =>
                    onNavigatePage(crumb.id, {
                      newTab: e.ctrlKey || e.metaKey,
                    })
                  }
                  onAuxClick={(e) => {
                    if (e.button === 1) {
                      e.preventDefault();
                      onNavigatePage(crumb.id, { newTab: true });
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 px-1.5 py-1 rounded-md truncate transition max-w-[160px] sm:max-w-[220px] ${
                    isLast
                      ? 'text-textPrimary font-medium hover:bg-hover'
                      : 'text-textSecondary hover:text-textPrimary hover:bg-hover'
                  }`}
                >
                  {crumb.icon && (
                    <PageIconView
                      icon={crumb.icon}
                      size="sm"
                      className="text-textMuted"
                    />
                  )}
                  <span className="truncate">
                    {crumb.title?.trim() || 'Untitled'}
                  </span>
                </button>
              </React.Fragment>
            );
          })}
        </nav>

        {prefs.locked && (
          <button
            type="button"
            onClick={() => onUpdatePrefs({ locked: false })}
            title="Page is locked — click to unlock"
            className="ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] text-textSecondary hover:text-textPrimary hover:bg-hover transition shrink-0"
          >
            <Lock className="w-3 h-3 text-textMuted" />
            <span>Locked</span>
          </button>
        )}

        {/* Dynamic Island-style Status Morph Capsule */}
        {(statusMessage || saveStatus === 'saving' || saveStatus === 'error' || showSavedChip) && (
          <div
            role="status"
            data-status-island="true"
            className={`nf-island ml-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border shrink-0 ${
              saveStatus === 'error' && !statusMessage
                ? 'bg-[var(--notion-highlight-red)] border-[var(--notion-text-red)]/30 text-[var(--notion-text-red)]'
                : statusMessage || showSavedChip
                ? 'bg-elevated border-borderStrong/80 text-textPrimary shadow-sm'
                : 'bg-elevated/70 border-borderSubtle text-textSecondary'
            }`}
          >
            {statusMessage ? (
              <>
                <Check className="w-3 h-3 text-accent shrink-0" />
                <span className="truncate max-w-[200px]">{statusMessage}</span>
              </>
            ) : saveStatus === 'saving' ? (
              <>
                <Loader2 className="w-3 h-3 animate-spin text-accent shrink-0" />
                <span>Saving…</span>
              </>
            ) : saveStatus === 'error' ? (
              <span>Save error</span>
            ) : (
              <>
                <Check className="w-3 h-3 text-[var(--notion-text-green)] shrink-0" />
                <span>Saved</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Right: Focus Timer Pill + Quiet Ghost Controls — Export, ★ Favorite, ••• Page Settings */}
      <div className="flex items-center gap-1 shrink-0">
        {focusTimerSlot}
        {activePageId && (
          <div className="flex items-center gap-0.5 shrink-0">
          {/* Quiet Ghost Export */}
          <div className="relative">
            <button
              ref={exportBtnRef}
              type="button"
              disabled={exportingPdf}
              onClick={() => {
                setMoreOpen(false);
                if (exportOpen) {
                  setExportOpen(false);
                  return;
                }
                const rect = exportBtnRef.current?.getBoundingClientRect();
                if (rect) {
                  const menuWidth = 248;
                  const left = Math.max(
                    12,
                    Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12)
                  );
                  setExportMenuPos({ top: rect.bottom + 6, left });
                }
                setExportOpen(true);
              }}
              className="px-2 py-1 rounded-md text-xs text-textSecondary hover:text-textPrimary hover:bg-hover disabled:opacity-40 transition inline-flex items-center gap-1.5"
            >
              {exportingPdf && <Loader2 className="w-3 h-3 animate-spin" />}
              <span>{exportingPdf ? 'Exporting...' : 'Export'}</span>
            </button>

            {exportOpen &&
              exportMenuPos &&
              createPortal(
                <div
                  ref={exportMenuRef}
                  style={{
                    position: 'fixed',
                    top: exportMenuPos.top,
                    left: exportMenuPos.left,
                    zIndex: 9999,
                  }}
                  className="no-print w-62 min-w-[248px] rounded-xl notion-popover p-1 text-xs text-textPrimary select-none"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setExportOpen(false);
                      onExportPdf();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md hover:bg-hover text-left transition"
                  >
                    <FileText className="w-3.5 h-3.5 text-textMuted shrink-0" />
                    <div>
                      <div className="font-medium">PDF (NotebookLM-Ready)</div>
                      <div className="text-[11px] text-textSecondary">
                        Clean light paginated print layout
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setExportOpen(false);
                      onExportMarkdown();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md hover:bg-hover text-left transition"
                  >
                    <FileCode2 className="w-3.5 h-3.5 text-textMuted shrink-0" />
                    <div>
                      <div className="font-medium">Markdown (.md)</div>
                      <div className="text-[11px] text-textSecondary">
                        Frontmatter, math, code &amp; toggles
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setExportOpen(false);
                      onExportZip();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md hover:bg-hover text-left transition"
                  >
                    <FileArchive className="w-3.5 h-3.5 text-textMuted shrink-0" />
                    <div>
                      <div className="font-medium">Page Tree Bundle (.zip)</div>
                      <div className="text-[11px] text-textSecondary">
                        Page, sub-pages &amp; bundled assets
                      </div>
                    </div>
                  </button>

                  <div className="my-1 border-t border-borderSubtle" />

                  <a
                    href={storage.getPrintPageUrl(activePageId)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setExportOpen(false)}
                    className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md hover:bg-hover text-textSecondary hover:text-textPrimary transition"
                  >
                    <span>Open print preview</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>,
                document.body
              )}
          </div>

          {/* Comments Toggle */}
          <button
            type="button"
            onClick={onToggleComments}
            title="Comments"
            aria-label="Comments"
            className={`relative p-1.5 rounded-md transition ${
              commentsOpen
                ? 'bg-hover text-textPrimary'
                : 'text-textSecondary hover:text-textPrimary hover:bg-hover'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            {commentCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-1 rounded-full bg-accent text-white text-[9px] font-semibold flex items-center justify-center">
                {commentCount}
              </span>
            )}
          </button>

          {/* ★ Favorite Toggle */}
          <button
            type="button"
            onClick={onToggleFavorite}
            title={isFavorite ? 'Remove from Favorites' : 'Add to Favorites'}
            aria-label={isFavorite ? 'Remove from Favorites' : 'Add to Favorites'}
            className="p-1.5 rounded-md text-textSecondary hover:text-textPrimary hover:bg-hover transition"
          >
            <Star
              className={`w-4 h-4 ${
                isFavorite ? 'text-amber-500 fill-amber-500' : ''
              }`}
            />
          </button>

          {/* ••• Page Settings Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setExportOpen(false);
                setMoreOpen((prev) => !prev);
              }}
              title="Style, export & more"
              aria-label="Page settings"
              className="p-1.5 rounded-md text-textSecondary hover:text-textPrimary hover:bg-hover transition"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {moreOpen && (
              <PageSettingsMenu
                prefs={prefs}
                updatedAt={updatedAt}
                wordCount={wordCount}
                charCount={charCount}
                readingTimeMinutes={readingTimeMinutes}
                onUpdatePrefs={onUpdatePrefs}
                onDuplicate={onDuplicatePage}
                onMoveTo={onMoveToPage}
                onSaveAsTemplate={onSaveAsTemplate}
                onOpenHistory={onOpenHistory}
                onOpenFlashcards={onOpenFlashcards}
                onDelete={onDeletePage}
                onClose={() => setMoreOpen(false)}
              />
            )}
          </div>
        </div>
      )}
      </div>
    </header>
  );
};
