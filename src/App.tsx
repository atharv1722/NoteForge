import React, { useCallback, useEffect, useRef, useState } from 'react';
import type {
  PageCover,
  PageDocument,
  ProseMirrorNode,
  TreeNodeMeta,
} from '../shared/types';
import { apiClient, IS_STATIC_DEMO } from './api/client';
import { WorkspaceProvider } from './context/WorkspaceContext';
import { Sidebar } from './components/Sidebar/Sidebar';
import { TopBar, type SaveStatus } from './components/TopBar/TopBar';
import { PageHeader } from './components/PageHeader/PageHeader';
import { NoteEditor } from './components/Editor/NoteEditor';
import { CommandSearchModal } from './components/Modals/CommandSearchModal';
import { ImageLightboxModal } from './components/Modals/ImageLightboxModal';
import { FilePlus2, Loader2 } from 'lucide-react';

export const WorkspaceApp: React.FC = () => {
  const [treeNodes, setTreeNodes] = useState<TreeNodeMeta[]>([]);
  const [activePage, setActivePage] = useState<PageDocument | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(true);

  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [exportingPdf, setExportingPdf] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [lightbox, setLightbox] = useState<{
    src: string | null;
    caption?: string;
  }>({ src: null });

  const editorFocusRef = useRef<{ focusStart: () => void } | null>(null);
  const pendingPatchRef = useRef<{
    pageId: string;
    patch: {
      title?: string;
      icon?: string;
      cover?: PageCover;
      content?: ProseMirrorNode;
    };
  } | null>(null);
  const debounceTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  // Apply Dark / Light class to <html>
  useEffect(() => {
    const html = document.documentElement;
    if (theme === 'dark') {
      html.classList.add('dark');
    } else {
      html.classList.remove('dark');
    }
  }, [theme]);

  const flushPendingSave = useCallback(async () => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const pending = pendingPatchRef.current;
    if (!pending) return;
    pendingPatchRef.current = null;

    setSaveStatus('saving');
    try {
      const { tree } = await apiClient.updatePage(pending.pageId, pending.patch);
      setTreeNodes(tree.nodes);
      setSaveStatus('saved');
    } catch (err) {
      console.error('Atomic disk save error:', err);
      setSaveStatus('error');
    }
  }, []);

  const scheduleDebouncedSave = useCallback(
    (
      pageId: string,
      patch: {
        title?: string;
        icon?: string;
        cover?: PageCover;
        content?: ProseMirrorNode;
      }
    ) => {
      const existing = pendingPatchRef.current;
      if (existing && existing.pageId !== pageId) {
        void flushPendingSave();
      }

      pendingPatchRef.current = {
        pageId,
        patch: {
          ...(pendingPatchRef.current?.pageId === pageId
            ? pendingPatchRef.current.patch
            : {}),
          ...patch,
        },
      };

      setSaveStatus('saving');
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = window.setTimeout(() => {
        void flushPendingSave();
      }, 350);
    },
    [flushPendingSave]
  );

  const loadAndSelectPage = useCallback(
    async (pageId: string) => {
      await flushPendingSave();
      try {
        const doc = await apiClient.getPage(pageId);
        setActivePage(doc);
        document.title = `${doc.title || 'Untitled'} — NoteForge Local`;
        if (IS_STATIC_DEMO) {
          const url = new URL(window.location.href);
          url.searchParams.set('page', pageId);
          window.history.replaceState(null, '', url.toString());
        } else {
          window.history.replaceState(null, '', `/page/${encodeURIComponent(pageId)}`);
        }
        void apiClient.updateSettings({ lastActivePageId: pageId });
      } catch (err) {
        console.error('Failed to load page:', err);
      }
    },
    [flushPendingSave]
  );

  // Initial Workspace Load
  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const [tree, settings] = await Promise.all([
          apiClient.getTree(),
          apiClient.getSettings(),
        ]);
        if (cancelled) return;

        setTreeNodes(tree.nodes);
        setTheme(settings.theme || 'dark');

        const queryPageId = new URLSearchParams(window.location.search).get('page');
        const urlMatch = window.location.pathname.match(/^\/page\/([^/]+)/);
        const requestedId = queryPageId ?? (urlMatch ? decodeURIComponent(urlMatch[1]) : null);
        const activeCandidates = tree.nodes.filter((n) => !n.isTrashed);

        const initialTarget =
          activeCandidates.find((n) => n.id === requestedId)?.id ??
          activeCandidates.find((n) => n.id === settings.lastActivePageId)?.id ??
          activeCandidates[0]?.id ??
          null;

        if (initialTarget) {
          const doc = await apiClient.getPage(initialTarget);
          if (!cancelled) {
            setActivePage(doc);
            document.title = `${doc.title || 'Untitled'} — NoteForge Local`;
          }
        }
      } catch (err) {
        console.error('Workspace initialization failed:', err);
      } finally {
        if (!cancelled) setLoadingWorkspace(false);
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  // Global Keyboard Shortcuts: Ctrl+K, Ctrl+\, Ctrl+Shift+F
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if ((e.ctrlKey || e.metaKey) && e.key === '\\') {
        e.preventDefault();
        setSidebarCollapsed((prev) => !prev);
      } else if (
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        e.key.toLowerCase() === 'f'
      ) {
        e.preventDefault();
        setFocusMode((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Flush pending autosave before unload
  useEffect(() => {
    const onBeforeUnload = () => {
      if (pendingPatchRef.current) {
        void flushPendingSave();
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [flushPendingSave]);

  const handleToggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    void apiClient.updateSettings({ theme: next });
  };

  const handleCreatePage = async (parentId: string | null) => {
    await flushPendingSave();
    try {
      const { page, tree } = await apiClient.createPage({
        parentId,
        title: 'Untitled Lecture Notes',
        icon: parentId ? '📝' : 'eng:book',
        cover: parentId
          ? { type: 'none', value: '', focalY: 50 }
          : { type: 'gradient', value: 'cyber-blueprint', focalY: 50 },
      });
      setTreeNodes(tree.nodes);
      setActivePage(page);
      if (IS_STATIC_DEMO) {
        const url = new URL(window.location.href);
        url.searchParams.set('page', page.id);
        window.history.replaceState(null, '', url.toString());
      } else {
        window.history.replaceState(null, '', `/page/${encodeURIComponent(page.id)}`);
      }
    } catch (err) {
      console.error('Create page failed:', err);
    }
  };

  const handleRenameFromSidebar = async (pageId: string, newTitle: string) => {
    if (activePage && activePage.id === pageId) {
      setActivePage({ ...activePage, title: newTitle });
    }
    setTreeNodes((prev) =>
      prev.map((n) => (n.id === pageId ? { ...n, title: newTitle } : n))
    );
    try {
      const { tree } = await apiClient.updatePage(pageId, { title: newTitle });
      setTreeNodes(tree.nodes);
    } catch (err) {
      console.error('Rename failed:', err);
    }
  };

  const handleDuplicatePage = async (pageId: string) => {
    await flushPendingSave();
    try {
      const { page, tree } = await apiClient.duplicatePage(pageId);
      setTreeNodes(tree.nodes);
      setActivePage(page);
      showToast(`Duplicated "${page.title}"`);
    } catch (err) {
      console.error('Duplicate page failed:', err);
    }
  };

  const handleMovePage = async (
    pageId: string,
    newParentId: string | null,
    newIndex: number
  ) => {
    try {
      const { tree } = await apiClient.movePage(pageId, newParentId, newIndex);
      setTreeNodes(tree.nodes);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to move page');
    }
  };

  const handleTrashPage = async (pageId: string) => {
    await flushPendingSave();
    try {
      const { tree } = await apiClient.trashPage(pageId);
      setTreeNodes(tree.nodes);

      const remaining = tree.nodes.filter((n) => !n.isTrashed);
      if (activePage && !remaining.some((n) => n.id === activePage.id)) {
        if (remaining[0]) {
          await loadAndSelectPage(remaining[0].id);
        } else {
          setActivePage(null);
        }
      }
      showToast('Moved page to Trash');
    } catch (err) {
      console.error('Trash page failed:', err);
    }
  };

  const handleRestorePage = async (pageId: string) => {
    try {
      const { tree } = await apiClient.restorePage(pageId);
      setTreeNodes(tree.nodes);
      if (!activePage) {
        await loadAndSelectPage(pageId);
      }
      showToast('Restored page from Trash');
    } catch (err) {
      console.error('Restore failed:', err);
    }
  };

  const handlePermanentDelete = async (pageId: string) => {
    try {
      const { tree } = await apiClient.permanentlyDeletePage(pageId);
      setTreeNodes(tree.nodes);
    } catch (err) {
      console.error('Permanent delete failed:', err);
    }
  };

  const handleEmptyTrash = async () => {
    try {
      const { tree } = await apiClient.emptyTrash();
      setTreeNodes(tree.nodes);
      showToast('Emptied Trash permanently');
    } catch (err) {
      console.error('Empty trash failed:', err);
    }
  };

  const handleExportPdf = async (targetId?: string, targetTitle?: string) => {
    const id = targetId ?? activePage?.id;
    const title = targetTitle ?? activePage?.title ?? 'Untitled';
    if (!id || exportingPdf) return;

    await flushPendingSave();
    setExportingPdf(true);
    try {
      const result = await apiClient.exportPdf(id, title);
      if (result.mode === 'downloaded') {
        showToast('Exported NotebookLM-ready vector PDF');
      } else {
        showToast('Opened print view for browser PDF save');
      }
    } catch (err) {
      showToast(
        `PDF export error: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportMarkdown = async () => {
    if (!activePage) return;
    await flushPendingSave();
    apiClient.downloadMarkdown(activePage.id);
    showToast('Downloaded clean Markdown (.md)');
  };

  if (loadingWorkspace) {
    return (
      <div className="min-h-screen bg-canvas text-textPrimary flex items-center justify-center gap-2.5 text-sm">
        <Loader2 className="w-5 h-5 text-accent animate-spin" />
        <span>Loading local workspace from ./workspace_data/...</span>
      </div>
    );
  }

  return (
    <WorkspaceProvider
      value={{
        treeNodes,
        activePageId: activePage?.id ?? null,
        isPrintMode: false,
        forceExpandAll: false,
        onNavigatePage: (id) => {
          void loadAndSelectPage(id);
        },
        onOpenLightbox: (src, caption) => {
          setLightbox({ src, caption });
        },
      }}
    >
      <div className="min-h-screen bg-canvas text-textPrimary flex">
        {!focusMode && (
          <Sidebar
            collapsed={sidebarCollapsed}
            treeNodes={treeNodes}
            activePageId={activePage?.id ?? null}
            onCollapse={() => setSidebarCollapsed(true)}
            onSelectPage={(id) => {
              void loadAndSelectPage(id);
            }}
            onCreatePage={(parentId) => {
              void handleCreatePage(parentId);
            }}
            onRenamePage={(id, nextTitle) => {
              void handleRenameFromSidebar(id, nextTitle);
            }}
            onDuplicatePage={(id) => {
              void handleDuplicatePage(id);
            }}
            onExportPdfPage={(id, title) => {
              void handleExportPdf(id, title);
            }}
            onMovePage={(id, newParentId, idx) => {
              void handleMovePage(id, newParentId, idx);
            }}
            onTrashPage={(id) => {
              void handleTrashPage(id);
            }}
            onRestorePage={(id) => {
              void handleRestorePage(id);
            }}
            onPermanentDeletePage={(id) => {
              void handlePermanentDelete(id);
            }}
            onEmptyTrash={() => {
              void handleEmptyTrash();
            }}
            onOpenSearch={() => setSearchOpen(true)}
            onDownloadBackup={() => {
              apiClient.downloadBackupZip();
              showToast('Streaming ./workspace_data/ .zip backup');
            }}
          />
        )}

        <div className="flex-1 min-w-0 flex flex-col min-h-screen">
          <TopBar
            activePageId={activePage?.id ?? null}
            treeNodes={treeNodes}
            sidebarCollapsed={sidebarCollapsed}
            focusMode={focusMode}
            theme={theme}
            saveStatus={saveStatus}
            exportingPdf={exportingPdf}
            onToggleSidebar={() => setSidebarCollapsed((prev) => !prev)}
            onToggleFocusMode={() => setFocusMode((prev) => !prev)}
            onToggleTheme={handleToggleTheme}
            onNavigatePage={(id) => {
              void loadAndSelectPage(id);
            }}
            onOpenSearch={() => setSearchOpen(true)}
            onExportPdf={() => {
              void handleExportPdf();
            }}
            onExportMarkdown={() => {
              void handleExportMarkdown();
            }}
          />

          {activePage ? (
            <main className="flex-1 pb-32">
              <PageHeader
                title={activePage.title}
                icon={activePage.icon}
                cover={activePage.cover}
                onChangeTitle={(nextTitle) => {
                  setActivePage((prev) =>
                    prev ? { ...prev, title: nextTitle } : prev
                  );
                  setTreeNodes((prev) =>
                    prev.map((n) =>
                      n.id === activePage.id ? { ...n, title: nextTitle } : n
                    )
                  );
                  document.title = `${nextTitle || 'Untitled'} — NoteForge Local`;
                  scheduleDebouncedSave(activePage.id, { title: nextTitle });
                }}
                onChangeIcon={(nextIcon) => {
                  setActivePage((prev) =>
                    prev ? { ...prev, icon: nextIcon } : prev
                  );
                  setTreeNodes((prev) =>
                    prev.map((n) =>
                      n.id === activePage.id ? { ...n, icon: nextIcon } : n
                    )
                  );
                  scheduleDebouncedSave(activePage.id, { icon: nextIcon });
                }}
                onChangeCover={(nextCover) => {
                  setActivePage((prev) =>
                    prev ? { ...prev, cover: nextCover } : prev
                  );
                  setTreeNodes((prev) =>
                    prev.map((n) =>
                      n.id === activePage.id ? { ...n, cover: nextCover } : n
                    )
                  );
                  scheduleDebouncedSave(activePage.id, { cover: nextCover });
                }}
                onEnterToEditor={() => {
                  editorFocusRef.current?.focusStart();
                }}
              />

              <div className="max-w-4xl mx-auto px-6 sm:px-14">
                <NoteEditor
                  pageId={activePage.id}
                  initialContent={activePage.content}
                  treeNodes={treeNodes}
                  editorRefOut={editorFocusRef}
                  onContentChange={(nextDoc) => {
                    setActivePage((prev) =>
                      prev ? { ...prev, content: nextDoc } : prev
                    );
                    scheduleDebouncedSave(activePage.id, { content: nextDoc });
                  }}
                />
              </div>
            </main>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-12 text-center">
              <p className="text-sm text-textSecondary mb-4">
                No active study notebook selected.
              </p>
              <button
                type="button"
                onClick={() => {
                  void handleCreatePage(null);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-accent text-white text-xs font-medium shadow-lg hover:opacity-95 transition"
              >
                <FilePlus2 className="w-4 h-4" />
                <span>Create First Study Notebook</span>
              </button>
            </div>
          )}
        </div>

        {/* Ctrl+K Search & Command Palette */}
        <CommandSearchModal
          open={searchOpen}
          onClose={() => setSearchOpen(false)}
          onSelectPage={(id) => {
            void loadAndSelectPage(id);
          }}
          onCreateRootPage={() => {
            void handleCreatePage(null);
          }}
          onExportPdf={() => {
            void handleExportPdf();
          }}
          onExportMarkdown={() => {
            void handleExportMarkdown();
          }}
          onToggleTheme={handleToggleTheme}
          onToggleFocusMode={() => setFocusMode((prev) => !prev)}
          onDownloadBackup={() => apiClient.downloadBackupZip()}
        />

        {/* Full-Screen Image Lightbox Zoom */}
        <ImageLightboxModal
          src={lightbox.src}
          caption={lightbox.caption}
          onClose={() => setLightbox({ src: null })}
        />

        {/* Subtle Toast Notification */}
        {toastMessage && (
          <div className="no-print fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-elevated border border-borderStrong shadow-2xl text-xs font-medium text-textPrimary flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-accent" />
            <span>{toastMessage}</span>
          </div>
        )}
      </div>
    </WorkspaceProvider>
  );
};

export default WorkspaceApp;
