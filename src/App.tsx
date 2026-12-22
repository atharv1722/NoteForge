import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_PAGE_PREFERENCES,
  type DatabaseData,
  type DatabasePropertySchema,
  type DatabaseRow,
  type OpenTabState,
  type PageComment,
  type PageCover,
  type PageDocument,
  type PageHistorySnapshot,
  type PagePreferences,
  type PageTemplate,
  type ProseMirrorNode,
  type TabViewTarget,
  type ThemeId,
  type TimetableData,
  type TimetableSlot,
  type TreeNodeMeta,
  type WorkspaceMeta,
} from '../shared/types';
import { extractPlainTextIndex } from '../shared/textExtractor';
import { storage } from './storage';
import {
  exportPageAsCleanMarkdown,
  exportPageTreeAsZip,
} from './exporters/exportService';
import { applyThemeToDocument, getPageFontClass } from './theme/themeEngine';
import { WorkspaceProvider } from './context/WorkspaceContext';
import { TabBar } from './components/TabBar/TabBar';
import { NewTabPicker } from './components/Views/NewTabPicker';
import { HomeView } from './components/Views/HomeView';
import {
  normalizeTimetableData,
  TimetableView,
} from './components/Timetable/TimetableView';
import { BUILT_IN_TEMPLATES } from './templates/builtInTemplates';
import { Sidebar } from './components/Sidebar/Sidebar';
import { TopBar, type SaveStatus } from './components/TopBar/TopBar';
import {
  createInitialFocusTimer,
  FocusTimerPill,
  type FocusTimerState,
} from './components/TopBar/FocusTimerPill';
import { PageHeader } from './components/PageHeader/PageHeader';
import { NoteEditor } from './components/Editor/NoteEditor';
import {
  QuickFindModal,
  type PaletteCommand,
} from './components/Modals/QuickFindModal';
import { FlashcardsModal } from './components/Modals/FlashcardsModal';
import { SettingsModal } from './components/Modals/SettingsModal';
import { TrashModal } from './components/Modals/TrashModal';
import { MoveToModal } from './components/Modals/MoveToModal';
import { ImportModal } from './components/Modals/ImportModal';
import { TemplatesModal } from './components/Modals/TemplatesModal';
import { BacklinksPanel } from './components/Page/BacklinksPanel';
import { CommentsDrawer } from './components/Drawers/CommentsDrawer';
import { HistoryDrawer } from './components/Drawers/HistoryDrawer';
import { DatabaseWorkspaceView } from './components/Database/DatabaseWorkspaceView';
import {
  createDefaultDatabaseData,
  getRowTitle,
} from './database/databaseHelpers';
import { databaseStore } from './database/databaseStore';
import { ImageLightboxModal } from './components/Modals/ImageLightboxModal';
import { FilePlus2, Loader2 } from 'lucide-react';

function makeTabId(): string {
  return `tab_${Date.now().toString(36)}_${Math.random().toString(16).slice(2, 7)}`;
}

function createTabState(target: TabViewTarget): OpenTabState {
  return {
    id: makeTabId(),
    target,
    history: [target],
    historyIndex: 0,
    scrollTop: 0,
  };
}

export const WorkspaceApp: React.FC = () => {
  const [workspaceMeta, setWorkspaceMeta] = useState<WorkspaceMeta | null>(null);
  const [treeNodes, setTreeNodes] = useState<TreeNodeMeta[]>([]);
  const [tabs, setTabs] = useState<OpenTabState[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [activePage, setActivePage] = useState<PageDocument | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(true);

  const [theme, setTheme] = useState<ThemeId>('dark');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [exportingPdf, setExportingPdf] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [flashcardsOpen, setFlashcardsOpen] = useState(false);
  const [focusTimer, setFocusTimer] = useState<FocusTimerState>(() =>
    createInitialFocusTimer(25, 5)
  );
  const [editorRevision, setEditorRevision] = useState(0);
  const [moveToPageId, setMoveToPageId] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{
    src: string | null;
    caption?: string;
  }>({ src: null });

  const mainScrollRef = useRef<HTMLDivElement>(null);
  const editorFocusRef = useRef<{ focusStart: () => void } | null>(null);
  const preloadedPageRef = useRef<PageDocument | null>(null);
  const closedTabsStackRef = useRef<OpenTabState[]>([]);
  const tabsRef = useRef<OpenTabState[]>(tabs);
  const activeTabIdRef = useRef<string | null>(activeTabId);

  tabsRef.current = tabs;
  activeTabIdRef.current = activeTabId;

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
  const tabPersistTimerRef = useRef<number | null>(null);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? tabs[0] ?? null,
    [tabs, activeTabId]
  );

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  // Persist openTabs & activeTabId cleanly across reloads
  const scheduleTabPersistence = useCallback(
    (nextTabs: OpenTabState[], nextActiveId: string | null) => {
      if (tabPersistTimerRef.current !== null) {
        window.clearTimeout(tabPersistTimerRef.current);
      }
      tabPersistTimerRef.current = window.setTimeout(() => {
        void storage.updateMeta({
          openTabs: nextTabs,
          activeTabId: nextActiveId,
        });
      }, 220);
    },
    []
  );

  const captureCurrentScroll = useCallback((): OpenTabState[] => {
    const scrollEl = mainScrollRef.current;
    const currId = activeTabIdRef.current;
    const currentTabs = tabsRef.current;
    if (!scrollEl || !currId) return currentTabs;
    const top = scrollEl.scrollTop;
    return currentTabs.map((t) =>
      t.id === currId ? { ...t, scrollTop: top } : t
    );
  }, []);

  const activePageRef = useRef<PageDocument | null>(null);
  activePageRef.current = activePage;

  const makeHistorySnapshot = useCallback(
    (doc: { title: string; icon: string; content: ProseMirrorNode }): PageHistorySnapshot => {
      const idx = extractPlainTextIndex(doc.title, doc.content);
      const text = idx.fullText.trim();
      return {
        id: `snap_${Date.now().toString(36)}_${Math.random().toString(16).slice(2, 6)}`,
        title: doc.title,
        icon: doc.icon,
        content: JSON.parse(JSON.stringify(doc.content)) as ProseMirrorNode,
        wordCount: text ? text.split(/\s+/).filter(Boolean).length : 0,
        charCount: text.length,
        savedAt: new Date().toISOString(),
      };
    },
    []
  );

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
      const patchToSend: {
        title?: string;
        icon?: string;
        cover?: PageCover;
        content?: ProseMirrorNode;
        history?: PageHistorySnapshot[];
      } = { ...pending.patch };

      // Automatically capture a throttled version snapshot on meaningful title/content saves
      const curr = activePageRef.current;
      if (
        curr &&
        curr.id === pending.pageId &&
        (pending.patch.title !== undefined || pending.patch.content !== undefined)
      ) {
        const existingHistory = curr.history ?? [];
        const latest = existingHistory[0];
        const nextTitle = pending.patch.title ?? curr.title;
        const nextContent = pending.patch.content ?? curr.content;
        const elapsedMs = latest
          ? Date.now() - new Date(latest.savedAt).getTime()
          : Infinity;
        const serializedNext = JSON.stringify({ title: nextTitle, content: nextContent });
        const serializedLatest = latest
          ? JSON.stringify({ title: latest.title, content: latest.content })
          : '';

        if (serializedNext !== serializedLatest && elapsedMs >= 6000) {
          const snap = makeHistorySnapshot({
            title: nextTitle,
            icon: pending.patch.icon ?? curr.icon,
            content: nextContent,
          });
          patchToSend.history = [snap, ...existingHistory].slice(0, 20);
        }
      }

      const { page: savedPage, tree } = await storage.updatePage(
        pending.pageId,
        patchToSend
      );
      setTreeNodes(tree.nodes);
      if (patchToSend.history) {
        setActivePage((prev) =>
          prev && prev.id === savedPage.id
            ? { ...prev, history: savedPage.history }
            : prev
        );
      }
      setSaveStatus('saved');
    } catch (err) {
      console.error('Storage save error:', err);
      setSaveStatus('error');
    }
  }, [makeHistorySnapshot]);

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

  // Sync activePage document whenever activeTab.target changes
  const activeTarget = activeTab?.target ?? null;
  const activeTabScrollTop = activeTab?.scrollTop ?? 0;

  useEffect(() => {
    if (loadingWorkspace) return;
    let cancelled = false;

    async function syncTarget() {
      await flushPendingSave();

      if (
        !activeTarget ||
        activeTarget === '__NEW__' ||
        activeTarget === '__HOME__' ||
        activeTarget === '__TIMETABLE__'
      ) {
        setActivePage(null);
        document.title =
          activeTarget === '__HOME__'
            ? 'Home'
            : activeTarget === '__TIMETABLE__'
            ? 'Timetable'
            : activeTarget === '__NEW__'
            ? 'New tab'
            : workspaceMeta?.name || 'NoteForge';
        requestAnimationFrame(() => {
          if (mainScrollRef.current) {
            mainScrollRef.current.scrollTop = activeTabScrollTop;
          }
        });
        return;
      }

      try {
        const preloaded =
          preloadedPageRef.current?.id === activeTarget
            ? preloadedPageRef.current
            : null;
        if (preloaded) {
          preloadedPageRef.current = null;
        }
        const doc = preloaded ?? (await storage.getPage(activeTarget));
        if (cancelled) return;
        setActivePage(doc);
        document.title = doc.title?.trim() || 'Untitled';

        const url = new URL(window.location.href);
        url.searchParams.set('page', doc.id);
        window.history.replaceState(null, '', url.toString());

        const openedAt = new Date().toISOString();
        void storage.updatePage(doc.id, { lastOpenedAt: openedAt }).then(({ tree }) => {
          if (!cancelled) setTreeNodes(tree.nodes);
        });

        requestAnimationFrame(() => {
          if (mainScrollRef.current) {
            mainScrollRef.current.scrollTop = activeTabScrollTop;
          }
        });
      } catch {
        if (!cancelled) setActivePage(null);
      }
    }

    void syncTarget();
    return () => {
      cancelled = true;
    };
  }, [activeTab?.id, activeTarget, loadingWorkspace, flushPendingSave]);

  // Initial Workspace Load
  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        await storage.init();
        const [tree, meta] = await Promise.all([
          storage.getTree(),
          storage.getMeta(),
        ]);
        if (cancelled) return;

        setWorkspaceMeta(meta);
        setTreeNodes(tree.nodes);
        setTheme(meta.theme || 'dark');
        setSidebarCollapsed(Boolean(meta.sidebarCollapsed));

        const activeCandidates = tree.nodes.filter((n) => !n.isTrashed);
        const validIds = new Set(activeCandidates.map((n) => n.id));

        const queryPageId = new URLSearchParams(window.location.search).get('page');
        const urlMatch = window.location.pathname.match(/^\/page\/([^/]+)/);
        const requestedId =
          queryPageId ?? (urlMatch ? decodeURIComponent(urlMatch[1]) : null);

        // Filter persisted openTabs to valid non-trashed pages or special targets
        let restoredTabs = (meta.openTabs ?? []).filter(
          (t) =>
            t.target === '__NEW__' ||
            t.target === '__HOME__' ||
            t.target === '__TIMETABLE__' ||
            validIds.has(t.target)
        );

        if (restoredTabs.length === 0) {
          const fallbackTarget =
            (requestedId && validIds.has(requestedId) ? requestedId : null) ??
            activeCandidates[0]?.id ??
            '__NEW__';
          restoredTabs = [createTabState(fallbackTarget)];
        } else if (requestedId && validIds.has(requestedId)) {
          const existing = restoredTabs.find((t) => t.target === requestedId);
          if (!existing) {
            const added = createTabState(requestedId);
            restoredTabs = [...restoredTabs, added];
            meta.activeTabId = added.id;
          } else {
            meta.activeTabId = existing.id;
          }
        }

        const resolvedActiveTabId =
          restoredTabs.find((t) => t.id === meta.activeTabId)?.id ??
          restoredTabs[0].id;

        setTabs(restoredTabs);
        setActiveTabId(resolvedActiveTabId);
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

  // Tab & History Operations
  const selectTab = useCallback(
    (tabId: string) => {
      if (tabId === activeTabIdRef.current) return;
      const snapped = captureCurrentScroll();
      setTabs(snapped);
      setActiveTabId(tabId);
      scheduleTabPersistence(snapped, tabId);
    },
    [captureCurrentScroll, scheduleTabPersistence]
  );

  const openNewTab = useCallback(
    (target: TabViewTarget = '__NEW__') => {
      const snapped = captureCurrentScroll();
      const fresh = createTabState(target);
      const currIdx = snapped.findIndex((t) => t.id === activeTabIdRef.current);
      const nextTabs = [...snapped];
      if (target === '__NEW__' || currIdx === -1) {
        nextTabs.push(fresh);
      } else {
        nextTabs.splice(currIdx + 1, 0, fresh);
      }
      setTabs(nextTabs);
      setActiveTabId(fresh.id);
      scheduleTabPersistence(nextTabs, fresh.id);
    },
    [captureCurrentScroll, scheduleTabPersistence]
  );

  const navigateInActiveTab = useCallback(
    (target: TabViewTarget) => {
      const snapped = captureCurrentScroll();
      const currId = activeTabIdRef.current;
      if (!currId || snapped.length === 0) {
        const fresh = createTabState(target);
        setTabs([fresh]);
        setActiveTabId(fresh.id);
        scheduleTabPersistence([fresh], fresh.id);
        return;
      }

      const nextTabs = snapped.map((tab) => {
        if (tab.id !== currId) return tab;
        if (tab.target === target) return tab;
        const truncatedHistory = tab.history.slice(0, tab.historyIndex + 1);
        const nextHistory = [...truncatedHistory, target];
        return {
          ...tab,
          target,
          history: nextHistory,
          historyIndex: nextHistory.length - 1,
          scrollTop: 0,
        };
      });

      setTabs(nextTabs);
      scheduleTabPersistence(nextTabs, currId);
    },
    [captureCurrentScroll, scheduleTabPersistence]
  );

  const handleNavigateTarget = useCallback(
    (target: TabViewTarget, options?: { newTab?: boolean }) => {
      if (options?.newTab) {
        openNewTab(target);
      } else {
        navigateInActiveTab(target);
      }
    },
    [openNewTab, navigateInActiveTab]
  );

  const closeTab = useCallback(
    (tabId: string) => {
      const snapped = captureCurrentScroll();
      const idx = snapped.findIndex((t) => t.id === tabId);
      if (idx === -1) return;

      const closingTab = snapped[idx];
      closedTabsStackRef.current.push(closingTab);

      if (snapped.length === 1) {
        const replacement = createTabState('__NEW__');
        setTabs([replacement]);
        setActiveTabId(replacement.id);
        scheduleTabPersistence([replacement], replacement.id);
        return;
      }

      const nextTabs = snapped.filter((t) => t.id !== tabId);
      let nextActive = activeTabIdRef.current;
      if (nextActive === tabId) {
        const neighbor = nextTabs[Math.min(idx, nextTabs.length - 1)];
        nextActive = neighbor.id;
      }
      setTabs(nextTabs);
      setActiveTabId(nextActive);
      scheduleTabPersistence(nextTabs, nextActive);
    },
    [captureCurrentScroll, scheduleTabPersistence]
  );

  const reopenLastClosedTab = useCallback(() => {
    const popped = closedTabsStackRef.current.pop();
    if (!popped) return;
    const validIds = new Set(
      treeNodes.filter((n) => !n.isTrashed).map((n) => n.id)
    );
    if (
      popped.target !== '__NEW__' &&
      popped.target !== '__HOME__' &&
      popped.target !== '__TIMETABLE__' &&
      !validIds.has(popped.target)
    ) {
      return;
    }
    const snapped = captureCurrentScroll();
    const revived: OpenTabState = { ...popped, id: makeTabId() };
    const nextTabs = [...snapped, revived];
    setTabs(nextTabs);
    setActiveTabId(revived.id);
    scheduleTabPersistence(nextTabs, revived.id);
  }, [captureCurrentScroll, scheduleTabPersistence, treeNodes]);

  const reorderTabs = useCallback(
    (fromIndex: number, toIndex: number) => {
      const snapped = [...captureCurrentScroll()];
      if (
        fromIndex < 0 ||
        fromIndex >= snapped.length ||
        toIndex < 0 ||
        toIndex >= snapped.length
      ) {
        return;
      }
      const [moved] = snapped.splice(fromIndex, 1);
      snapped.splice(toIndex, 0, moved);
      setTabs(snapped);
      scheduleTabPersistence(snapped, activeTabIdRef.current);
    },
    [captureCurrentScroll, scheduleTabPersistence]
  );

  const canGoBack = Boolean(activeTab && activeTab.historyIndex > 0);
  const canGoForward = Boolean(
    activeTab && activeTab.historyIndex < activeTab.history.length - 1
  );

  const goBack = useCallback(() => {
    const snapped = captureCurrentScroll();
    const currId = activeTabIdRef.current;
    if (!currId) return;
    const nextTabs = snapped.map((tab) => {
      if (tab.id !== currId || tab.historyIndex <= 0) return tab;
      const nextIdx = tab.historyIndex - 1;
      return {
        ...tab,
        target: tab.history[nextIdx],
        historyIndex: nextIdx,
        scrollTop: 0,
      };
    });
    setTabs(nextTabs);
    scheduleTabPersistence(nextTabs, currId);
  }, [captureCurrentScroll, scheduleTabPersistence]);

  const goForward = useCallback(() => {
    const snapped = captureCurrentScroll();
    const currId = activeTabIdRef.current;
    if (!currId) return;
    const nextTabs = snapped.map((tab) => {
      if (tab.id !== currId || tab.historyIndex >= tab.history.length - 1) {
        return tab;
      }
      const nextIdx = tab.historyIndex + 1;
      return {
        ...tab,
        target: tab.history[nextIdx],
        historyIndex: nextIdx,
        scrollTop: 0,
      };
    });
    setTabs(nextTabs);
    scheduleTabPersistence(nextTabs, currId);
  }, [captureCurrentScroll, scheduleTabPersistence]);

  // Global Keyboard Shortcuts: Search, Sidebar, Tabs, and Back/Forward History
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;

      // Quick Find: Ctrl/Cmd+K or Ctrl/Cmd+P
      if (mod && !e.shiftKey && (e.key.toLowerCase() === 'k' || e.key.toLowerCase() === 'p')) {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
        return;
      }

      // Sidebar Toggle: Ctrl/Cmd+\
      if (mod && e.key === '\\') {
        e.preventDefault();
        setSidebarCollapsed((prev) => {
          const next = !prev;
          void storage.updateMeta({ sidebarCollapsed: next });
          return next;
        });
        return;
      }

      // Focus Mode: Ctrl/Cmd+Shift+F
      if (mod && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFocusMode((prev) => !prev);
        return;
      }

      // Reopen Last Closed Tab: Ctrl/Cmd+Shift+T or Alt+Shift+T (exclude Ctrl+Alt+T)
      if ((mod !== e.altKey) && e.shiftKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        reopenLastClosedTab();
        return;
      }

      // New Tab: Ctrl/Cmd+T or Alt+T (exclude Ctrl+Alt+T used for Expand/Collapse All Toggles)
      if ((mod !== e.altKey) && !e.shiftKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        openNewTab('__NEW__');
        return;
      }

      // Close Active Tab: Ctrl/Cmd+W (safe when >1 tab) or Alt+W
      if (((mod && tabsRef.current.length > 1) || e.altKey) && !e.shiftKey && e.key.toLowerCase() === 'w') {
        if (activeTabIdRef.current) {
          e.preventDefault();
          closeTab(activeTabIdRef.current);
        }
        return;
      }

      // Switch Tab: Ctrl/Cmd+1..9
      if (mod && !e.shiftKey && /^[1-9]$/.test(e.key)) {
        const currentTabs = tabsRef.current;
        if (currentTabs.length > 0) {
          e.preventDefault();
          const num = Number(e.key);
          const targetTab =
            num === 9
              ? currentTabs[currentTabs.length - 1]
              : currentTabs[Math.min(num - 1, currentTabs.length - 1)];
          if (targetTab) selectTab(targetTab.id);
        }
        return;
      }

      // History Back / Forward: Alt+Left/Right or Ctrl/Cmd+[ / ]
      if (
        (e.altKey && e.key === 'ArrowLeft') ||
        (mod && !e.shiftKey && e.key === '[')
      ) {
        e.preventDefault();
        goBack();
        return;
      }

      if (
        (e.altKey && e.key === 'ArrowRight') ||
        (mod && !e.shiftKey && e.key === ']')
      ) {
        e.preventDefault();
        goForward();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeTab, goBack, goForward, openNewTab, reopenLastClosedTab, selectTab]);

  useEffect(() => {
    const onBeforeUnload = () => {
      if (pendingPatchRef.current) {
        void flushPendingSave();
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [flushPendingSave]);

  const handleChangeTheme = (next: ThemeId) => {
    setTheme(next);
    setWorkspaceMeta((prev) => (prev ? { ...prev, theme: next } : prev));
    void storage.updateMeta({ theme: next });
  };

  const handleToggleTheme = () => {
    const next: ThemeId = theme === 'dark' ? 'light' : 'dark';
    handleChangeTheme(next);
  };

  const handleUpdateWorkspaceMeta = (patch: Partial<WorkspaceMeta>) => {
    setWorkspaceMeta((prev) => (prev ? { ...prev, ...patch } : prev));
    if (patch.theme) setTheme(patch.theme);
    void storage.updateMeta(patch);
  };

  const handleToggleFavorite = async (pageId: string, nextFavorite: boolean) => {
    setTreeNodes((prev) =>
      prev.map((n) =>
        n.id === pageId ? { ...n, isFavorite: nextFavorite } : n
      )
    );
    try {
      const { tree } = await storage.updatePage(pageId, {
        isFavorite: nextFavorite,
      });
      setTreeNodes(tree.nodes);
    } catch (err) {
      console.error('Favorite update failed:', err);
    }
  };

  const prefsVersionRef = useRef<number>(0);

  const handleUpdatePagePrefs = async (
    pageId: string,
    patch: Partial<PagePreferences>
  ) => {
    const reqVersion = ++prefsVersionRef.current;
    let mergedSnapshot: PagePreferences | null = null;

    setActivePage((prev) => {
      if (!prev || prev.id !== pageId) return prev;
      const merged: PagePreferences = {
        ...(prev.prefs ?? DEFAULT_PAGE_PREFERENCES),
        ...patch,
      };
      mergedSnapshot = merged;
      return { ...prev, prefs: merged };
    });
    setTreeNodes((prev) =>
      prev.map((n) => {
        if (n.id !== pageId) return n;
        const merged: PagePreferences = {
          ...(n.prefs ?? DEFAULT_PAGE_PREFERENCES),
          ...(mergedSnapshot ?? patch),
        };
        mergedSnapshot = merged;
        return { ...n, prefs: merged };
      })
    );
    try {
      const { page, tree } = await storage.updatePage(pageId, {
        prefs: mergedSnapshot ?? patch,
      });
      if (prefsVersionRef.current === reqVersion) {
        setTreeNodes(tree.nodes);
        setActivePage((prev) =>
          prev && prev.id === pageId ? { ...prev, prefs: page.prefs } : prev
        );
      }
    } catch (err) {
      console.error('Failed to update page preferences:', err);
    }
  };

  const handleReloadFullWorkspace = async () => {
    await flushPendingSave();
    const [tree, meta] = await Promise.all([
      storage.getTree(),
      storage.getMeta(),
    ]);
    setWorkspaceMeta(meta);
    setTreeNodes(tree.nodes);
    setTheme(meta.theme || 'dark');
    const firstActive = tree.nodes.find((n) => !n.isTrashed)?.id ?? '__NEW__';
    const freshTab = createTabState(firstActive);
    setTabs([freshTab]);
    setActiveTabId(freshTab.id);
    scheduleTabPersistence([freshTab], freshTab.id);
  };

  const handleWorkspaceReset = async () => {
    await flushPendingSave();
    const { meta, tree, firstPage } = await storage.resetWorkspace();
    setWorkspaceMeta(meta);
    setTreeNodes(tree.nodes);
    setTheme(meta.theme || 'dark');
    setActivePage(firstPage);
    const freshTab = createTabState(firstPage.id);
    setTabs([freshTab]);
    setActiveTabId(freshTab.id);
    scheduleTabPersistence([freshTab], freshTab.id);
  };

  const handleCreatePage = async (
    parentId: string | null,
    initialTitle = '',
    openInNew = false
  ) => {
    await flushPendingSave();
    try {
      const { page, tree } = await storage.createPage({
        parentId,
        title: initialTitle,
        icon: '',
        cover: { type: 'none', value: '', focalY: 50 },
      });
      preloadedPageRef.current = page;
      setTreeNodes(tree.nodes);
      setActivePage(page);
      if (openInNew) {
        openNewTab(page.id);
      } else {
        navigateInActiveTab(page.id);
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
      const { tree } = await storage.updatePage(pageId, { title: newTitle });
      setTreeNodes(tree.nodes);
    } catch (err) {
      console.error('Rename failed:', err);
    }
  };

  const handleDuplicatePage = async (pageId: string) => {
    await flushPendingSave();
    try {
      const { page, tree } = await storage.duplicatePage(pageId);
      setTreeNodes(tree.nodes);
      navigateInActiveTab(page.id);
      showToast(`Duplicated "${page.title || 'Untitled'}"`);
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
      const { tree } = await storage.movePage(pageId, newParentId, newIndex);
      setTreeNodes(tree.nodes);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to move page');
    }
  };

  const handleTrashPage = async (pageId: string) => {
    await flushPendingSave();
    try {
      const { tree } = await storage.trashPage(pageId);
      setTreeNodes(tree.nodes);

      const validIds = new Set(
        tree.nodes.filter((n) => !n.isTrashed).map((n) => n.id)
      );
      const fallbackTarget: TabViewTarget =
        tree.nodes.find((n) => !n.isTrashed)?.id ?? '__NEW__';

      const updatedTabs = tabsRef.current.map((t) =>
        t.target !== '__NEW__' &&
        t.target !== '__HOME__' &&
        t.target !== '__TIMETABLE__' &&
        !validIds.has(t.target)
          ? {
              ...t,
              target: fallbackTarget,
              history: [fallbackTarget],
              historyIndex: 0,
              scrollTop: 0,
            }
          : t
      );
      setTabs(updatedTabs);
      scheduleTabPersistence(updatedTabs, activeTabIdRef.current);
      showToast('Moved to Trash');
    } catch (err) {
      console.error('Trash page failed:', err);
    }
  };

  const handleRestorePage = async (pageId: string) => {
    try {
      const { tree } = await storage.restorePage(pageId);
      setTreeNodes(tree.nodes);
      if (activeTab?.target === '__NEW__') {
        navigateInActiveTab(pageId);
      }
      showToast('Restored page');
    } catch (err) {
      console.error('Restore failed:', err);
    }
  };

  const handlePermanentDelete = async (pageId: string) => {
    try {
      const { tree } = await storage.permanentlyDeletePage(pageId);
      setTreeNodes(tree.nodes);
    } catch (err) {
      console.error('Permanent delete failed:', err);
    }
  };

  const handleEmptyTrash = async () => {
    try {
      const { tree } = await storage.emptyTrash();
      setTreeNodes(tree.nodes);
      showToast('Emptied Trash');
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
      const result = await storage.exportPagePdf(id, title);
      if (result.mode === 'downloaded') {
        showToast('Exported PDF');
      } else {
        showToast('Opened print view');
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
    await exportPageAsCleanMarkdown(activePage.id);
    showToast('Downloaded Markdown (.md)');
  };

  const handleExportZip = async () => {
    if (!activePage) return;
    await flushPendingSave();
    try {
      const { pageCount, assetCount } = await exportPageTreeAsZip(activePage.id);
      showToast(
        `Exported ${pageCount} page${pageCount === 1 ? '' : 's'}${
          assetCount > 0 ? ` • ${assetCount} assets` : ''
        } (.zip)`
      );
    } catch (err) {
      showToast(
        `ZIP export error: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  };

  const handleUseTemplate = async (template: PageTemplate) => {
    await flushPendingSave();
    try {
      const clonedContent = JSON.parse(
        JSON.stringify(template.content)
      ) as ProseMirrorNode;
      const { page, tree } = await storage.createPage({
        parentId: null,
        title: template.name,
        icon: template.icon || '',
        cover: template.cover ?? { type: 'none', value: '', focalY: 50 },
        content: clonedContent,
      });
      preloadedPageRef.current = page;
      setTreeNodes(tree.nodes);
      setActivePage(page);
      navigateInActiveTab(page.id);
      showToast(`Created page from "${template.name}"`);
    } catch (err) {
      showToast(
        `Template error: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  };

  const handleSaveAsTemplate = async () => {
    if (!activePage) return;
    await flushPendingSave();
    const tplName = activePage.title?.trim() || 'Untitled Template';
    const nextTpl: PageTemplate = {
      id: `tpl_${Date.now().toString(36)}_${Math.random().toString(16).slice(2, 6)}`,
      name: tplName,
      description: `Saved from "${tplName}"`,
      icon: activePage.icon || 'eng:file:gray',
      cover: activePage.cover,
      content: JSON.parse(JSON.stringify(activePage.content)) as ProseMirrorNode,
      createdAt: new Date().toISOString(),
      isBuiltIn: false,
    };
    const nextTemplates = [nextTpl, ...(workspaceMeta?.templates ?? [])];
    handleUpdateWorkspaceMeta({ templates: nextTemplates });
    showToast(`Saved "${tplName}" as template`);
  };

  const handleDeleteTemplate = (templateId: string) => {
    const nextTemplates = (workspaceMeta?.templates ?? []).filter(
      (t) => t.id !== templateId
    );
    handleUpdateWorkspaceMeta({ templates: nextTemplates });
    showToast('Deleted custom template');
  };

  const handleChangeComments = async (nextComments: PageComment[]) => {
    if (!activePage) return;
    setActivePage((prev) =>
      prev && prev.id === activePage.id ? { ...prev, comments: nextComments } : prev
    );
    try {
      await storage.updatePage(activePage.id, { comments: nextComments });
    } catch (err) {
      console.error('Failed to save comments:', err);
    }
  };

  const handleRestoreSnapshot = async (snapshot: PageHistorySnapshot) => {
    if (!activePage) return;
    await flushPendingSave();
    // Save current state as a snapshot first so restoring is 100% reversible
    const backupCurrent = makeHistorySnapshot({
      title: activePage.title,
      icon: activePage.icon,
      content: activePage.content,
    });
    const nextHistory = [backupCurrent, ...(activePage.history ?? [])].slice(0, 20);
    const restoredContent = JSON.parse(
      JSON.stringify(snapshot.content)
    ) as ProseMirrorNode;

    try {
      const { page, tree } = await storage.updatePage(activePage.id, {
        title: snapshot.title,
        icon: snapshot.icon,
        content: restoredContent,
        history: nextHistory,
      });
      setTreeNodes(tree.nodes);
      setActivePage(page);
      setEditorRevision((prev) => prev + 1);
      document.title = page.title?.trim() || 'Untitled';
      showToast(`Restored version from ${new Date(snapshot.savedAt).toLocaleTimeString()}`);
    } catch (err) {
      showToast(
        `Restore failed: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  };

  const handleCreateDatabase = async (parentId: string | null = null) => {
    await flushPendingSave();
    try {
      const database = createDefaultDatabaseData();
      const { page, tree } = await storage.createPage({
        parentId,
        pageType: 'database',
        title: 'Untitled Database',
        icon: 'eng:database:blue',
        cover: { type: 'none', value: '', focalY: 50 },
        prefs: { fullWidth: true },
        database,
      });
      preloadedPageRef.current = page;
      setTreeNodes(tree.nodes);
      setActivePage(page);
      navigateInActiveTab(page.id);
      showToast('Created new database');
    } catch (err) {
      console.error('Create database failed:', err);
    }
  };

  useEffect(() => {
    return databaseStore.subscribe(() => {
      const curr = activePageRef.current;
      if (!curr || curr.pageType !== 'database') return;
      const entry = databaseStore.getEntry(curr.id);
      if (entry && entry.database !== curr.database) {
        setActivePage((prev) =>
          prev && prev.id === curr.id
            ? { ...prev, database: entry.database }
            : prev
        );
      }
    });
  }, []);

  const handleUpdateDatabase = async (nextDb: DatabaseData) => {
    if (!activePage) return;
    setActivePage((prev) =>
      prev && prev.id === activePage.id ? { ...prev, database: nextDb } : prev
    );
    await databaseStore.persistDatabase(activePage.id, nextDb, {
      title: activePage.title,
      icon: activePage.icon,
    });
  };

  const handleOpenRowAsFullPage = async (
    row: DatabaseRow,
    properties: DatabasePropertySchema[]
  ) => {
    if (!activePage) return;
    if (row.pageId && treeNodes.some((n) => n.id === row.pageId && !n.isTrashed)) {
      navigateInActiveTab(row.pageId);
      return;
    }
    const rowTitle = getRowTitle(row, properties);
    const { page, tree } = await storage.createPage({
      parentId: activePage.id,
      title: rowTitle,
      content: row.bodyContent ?? { type: 'doc', content: [{ type: 'paragraph' }] },
    });
    if (activePage.database) {
      const nextDb: DatabaseData = {
        ...activePage.database,
        rows: activePage.database.rows.map((r) =>
          r.id === row.id ? { ...r, pageId: page.id } : r
        ),
      };
      await handleUpdateDatabase(nextDb);
    }
    preloadedPageRef.current = page;
    setTreeNodes(tree.nodes);
    setActivePage(page);
    navigateInActiveTab(page.id);
  };

  const handleUpdateTimetable = (nextTimetable: TimetableData) => {
    handleUpdateWorkspaceMeta({ timetable: nextTimetable });
  };

  const handleOpenLectureNote = async (slot: TimetableSlot) => {
    if (
      slot.linkedPageId &&
      treeNodes.some((n) => n.id === slot.linkedPageId && !n.isTrashed)
    ) {
      navigateInActiveTab(slot.linkedPageId);
      return;
    }

    await flushPendingSave();
    const lectureTpl = BUILT_IN_TEMPLATES[0];
    const dateStamp = new Date().toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
    const noteTitle = `${slot.subject} — ${dateStamp}`;
    const clonedContent = lectureTpl
      ? (JSON.parse(JSON.stringify(lectureTpl.content)) as ProseMirrorNode)
      : { type: 'doc', content: [{ type: 'paragraph' }] };

    try {
      const { page, tree } = await storage.createPage({
        parentId: null,
        title: noteTitle,
        icon: `eng:book:${slot.color === 'default' ? 'blue' : slot.color}`,
        content: clonedContent,
      });
      const currentTt = normalizeTimetableData(workspaceMeta?.timetable);
      const nextTt: TimetableData = {
        ...currentTt,
        slots: currentTt.slots.map((s) =>
          s.id === slot.id ? { ...s, linkedPageId: page.id } : s
        ),
      };
      handleUpdateWorkspaceMeta({ timetable: nextTt });
      preloadedPageRef.current = page;
      setTreeNodes(tree.nodes);
      setActivePage(page);
      navigateInActiveTab(page.id);
      showToast(`Created lecture note "${noteTitle}"`);
    } catch (err) {
      showToast(
        `Lecture note error: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  };

  const activeTreeMeta = useMemo(
    () =>
      activePage
        ? treeNodes.find((n) => n.id === activePage.id) ?? null
        : null,
    [activePage, treeNodes]
  );

  const activePrefs: PagePreferences = useMemo(
    () => ({
      ...DEFAULT_PAGE_PREFERENCES,
      ...(workspaceMeta?.defaultFont
        ? { font: workspaceMeta.defaultFont }
        : {}),
      ...(activeTreeMeta?.prefs ?? {}),
      ...(activePage?.prefs ?? {}),
    }),
    [activePage?.prefs, activeTreeMeta?.prefs, workspaceMeta?.defaultFont]
  );

  const activePageStats = useMemo(() => {
    if (!activePage) return { words: 0, chars: 0, readMins: 0 };
    const idx =
      activePage.content
        ? extractPlainTextIndex(activePage.title, activePage.content, treeNodes)
        : activePage.plainTextIndex;
    const raw = [
      activePage.title,
      idx?.bodyText || '',
      (idx?.headings ?? []).join(' '),
    ]
      .join(' ')
      .trim();
    if (!raw) return { words: 0, chars: 0, readMins: 0 };
    const words = raw.split(/\s+/).filter(Boolean).length;
    const chars = raw.length;
    const readMins = words > 0 ? Math.max(1, Math.ceil(words / 200)) : 0;
    return { words, chars, readMins };
  }, [activePage, treeNodes]);
  const startFocusTimer = useCallback(
    (focusMins: number, breakMins: number) => {
      setFocusTimer({
        phase: 'focus',
        focusMins,
        breakMins,
        secondsLeft: focusMins * 60,
        running: true,
        finished: false,
      });
      showToast(`Started ${focusMins}m focus timer`);
    },
    [showToast]
  );

  const paletteCommands: PaletteCommand[] = useMemo(
    () => [
      {
        id: 'theme-oled',
        label: 'Switch theme: OLED Black',
        description: 'Pure #000000 surface',
        keywords: ['theme', 'oled', 'black', 'dark'],
        onRun: () => {
          handleChangeTheme('oled');
          showToast('Theme: OLED');
        },
      },
      {
        id: 'theme-dark',
        label: 'Switch theme: Dark',
        description: 'Notion #191919 dark surface',
        keywords: ['theme', 'dark'],
        onRun: () => {
          handleChangeTheme('dark');
          showToast('Theme: Dark');
        },
      },
      {
        id: 'theme-light',
        label: 'Switch theme: Light',
        description: 'Crisp #FFFFFF paper surface',
        keywords: ['theme', 'light', 'white'],
        onRun: () => {
          handleChangeTheme('light');
          showToast('Theme: Light');
        },
      },
      {
        id: 'open-timetable',
        label: 'Open Timetable',
        description: 'Mon–Sat weekly schedule & attendance tracker',
        keywords: ['timetable', 'schedule', 'classes', 'attendance'],
        onRun: () => handleNavigateTarget('__TIMETABLE__'),
      },
      {
        id: 'focus-25',
        label: 'Start 25m focus timer',
        description: 'Classic Pomodoro (25 / 5 min)',
        keywords: ['timer', 'pomodoro', 'focus', '25'],
        onRun: () => startFocusTimer(25, 5),
      },
      {
        id: 'focus-50',
        label: 'Start 50m focus timer',
        description: 'Deep work block (50 / 10 min)',
        keywords: ['timer', 'pomodoro', 'focus', '50'],
        onRun: () => startFocusTimer(50, 10),
      },
      ...(activePage && activePage.pageType !== 'database'
        ? [
            {
              id: 'flashcards',
              label: 'Generate flashcards from this page',
              description: 'Study toggles, H2 sections, and Q:/A: pairs',
              keywords: ['flashcards', 'study', 'quiz', 'deck', 'cards'],
              onRun: () => setFlashcardsOpen(true),
            },
            {
              id: 'toggle-full-width',
              label: activePrefs.fullWidth
                ? 'Switch to centered width'
                : 'Toggle full width',
              description: 'Expand or narrow reading column',
              keywords: ['width', 'full', 'wide', 'layout'],
              onRun: () =>
                void handleUpdatePagePrefs(activePage.id, {
                  fullWidth: !activePrefs.fullWidth,
                }),
            },
            {
              id: 'toggle-spellcheck',
              label:
                activePrefs.spellcheck === false
                  ? 'Enable spellcheck on this page'
                  : 'Disable spellcheck on this page',
              description: 'Toggle browser spellcheck underlines',
              keywords: ['spellcheck', 'spelling', 'grammar'],
              onRun: () =>
                void handleUpdatePagePrefs(activePage.id, {
                  spellcheck: activePrefs.spellcheck === false,
                }),
            },
          ]
        : []),
      {
        id: 'new-database',
        label: 'Create new database',
        description: 'Table, Board, Calendar, Timeline & Chart views',
        keywords: ['database', 'table', 'board', 'kanban', 'new'],
        onRun: () => void handleCreateDatabase(null),
      },
      {
        id: 'open-templates',
        label: 'Open Templates gallery',
        description: 'Lecture Notes, Bug Log, Meeting Notes & custom templates',
        keywords: ['templates', 'gallery', 'new'],
        onRun: () => setTemplatesOpen(true),
      },
    ],
    [activePage, activePrefs.fullWidth, activePrefs.spellcheck, startFocusTimer, showToast]
  );

  const activeWordCount = activePageStats.words;

  if (loadingWorkspace) {
    return (
      <div className="min-h-screen bg-canvas text-textSecondary flex items-center justify-center gap-2 text-xs">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Opening workspace...</span>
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
        onNavigatePage: (id, options) => {
          handleNavigateTarget(id, options);
        },
        onOpenLightbox: (src, caption) => {
          setLightbox({ src, caption });
        },
      }}
    >
      <div className="h-screen overflow-hidden bg-canvas text-textPrimary flex">
        {!focusMode && (
          <Sidebar
            collapsed={sidebarCollapsed}
            workspaceName={workspaceMeta?.name || 'My Workspace'}
            treeNodes={treeNodes}
            activeTarget={activeTab?.target ?? null}
            onCollapse={() => {
              setSidebarCollapsed(true);
              void storage.updateMeta({ sidebarCollapsed: true });
            }}
            onRenameWorkspace={(nextName) => {
              handleUpdateWorkspaceMeta({ name: nextName });
            }}
            onSelectHome={(options) => {
              handleNavigateTarget('__HOME__', options);
            }}
            onSelectTimetable={(options) => {
              handleNavigateTarget('__TIMETABLE__', options);
            }}
            onSelectPage={(id, options) => {
              handleNavigateTarget(id, options);
            }}
            onCreatePage={(parentId) => {
              void handleCreatePage(parentId);
            }}
            onCreateDatabase={(parentId) => {
              void handleCreateDatabase(parentId);
            }}
            onRenamePage={(id, nextTitle) => {
              void handleRenameFromSidebar(id, nextTitle);
            }}
            onToggleFavorite={(id, nextFav) => {
              void handleToggleFavorite(id, nextFav);
            }}
            onDuplicatePage={(id) => {
              void handleDuplicatePage(id);
            }}
            onOpenMoveToModal={(id) => {
              setMoveToPageId(id);
            }}
            onMovePage={(id, newParentId, idx) => {
              void handleMovePage(id, newParentId, idx);
            }}
            onTrashPage={(id) => {
              void handleTrashPage(id);
            }}
            onOpenSearch={() => setSearchOpen(true)}
            onOpenTemplates={() => setTemplatesOpen(true)}
            onOpenImport={() => setImportOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenTrash={() => setTrashOpen(true)}
          />
        )}

        <div className="flex-1 min-w-0 flex flex-col h-screen overflow-hidden">
          {!focusMode && (
            <TabBar
              tabs={tabs}
              activeTabId={activeTab?.id ?? null}
              treeNodes={treeNodes}
              sidebarCollapsed={sidebarCollapsed}
              onExpandSidebar={() => {
                setSidebarCollapsed(false);
                void storage.updateMeta({ sidebarCollapsed: false });
              }}
              onSelectTab={selectTab}
              onCloseTab={closeTab}
              onNewTab={() => openNewTab('__NEW__')}
              onReorderTabs={reorderTabs}
            />
          )}

          {activeTab?.target !== '__NEW__' &&
            activeTab?.target !== '__HOME__' &&
            activeTab?.target !== '__TIMETABLE__' && (
            <TopBar
              activePageId={activePage?.id ?? null}
              treeNodes={treeNodes}
              prefs={activePrefs}
              isFavorite={Boolean(activeTreeMeta?.isFavorite)}
              updatedAt={activePage?.updatedAt ?? new Date().toISOString()}
              wordCount={activePageStats.words}
              charCount={activePageStats.chars}
              readingTimeMinutes={activePageStats.readMins}
              canGoBack={canGoBack}
              canGoForward={canGoForward}
              focusMode={focusMode}
              saveStatus={saveStatus}
              statusMessage={toastMessage}
              scrollContainerRef={mainScrollRef}
              exportingPdf={exportingPdf}
              commentCount={(activePage?.comments ?? []).filter((c) => !c.resolved).length}
              commentsOpen={commentsOpen}
              focusTimerSlot={
                <FocusTimerPill
                  state={focusTimer}
                  onChangeState={setFocusTimer}
                  onNotify={showToast}
                />
              }
              onGoBack={goBack}
              onGoForward={goForward}
              onNavigatePage={(id, options) => handleNavigateTarget(id, options)}
              onToggleFavorite={() => {
                if (activePage) {
                  void handleToggleFavorite(
                    activePage.id,
                    !activeTreeMeta?.isFavorite
                  );
                }
              }}
              onToggleComments={() => {
                setHistoryOpen(false);
                setCommentsOpen((prev) => !prev);
              }}
              onUpdatePrefs={(patch) => {
                if (activePage) {
                  void handleUpdatePagePrefs(activePage.id, patch);
                }
              }}
              onDuplicatePage={() => {
                if (activePage) {
                  void handleDuplicatePage(activePage.id);
                }
              }}
              onMoveToPage={() => {
                if (activePage) {
                  setMoveToPageId(activePage.id);
                }
              }}
              onSaveAsTemplate={() => {
                void handleSaveAsTemplate();
              }}
              onOpenHistory={() => {
                setCommentsOpen(false);
                setHistoryOpen(true);
              }}
              onOpenFlashcards={
                activePage && activePage.pageType !== 'database'
                  ? () => setFlashcardsOpen(true)
                  : undefined
              }
              onDeletePage={() => {
                if (activePage) {
                  void handleTrashPage(activePage.id);
                }
              }}
              onToggleFocusMode={() => setFocusMode((prev) => !prev)}
              onExportPdf={() => {
                void handleExportPdf();
              }}
              onExportMarkdown={() => {
                void handleExportMarkdown();
              }}
              onExportZip={() => {
                void handleExportZip();
              }}
            />
          )}

          <div
            ref={mainScrollRef}
            className="flex-1 overflow-y-auto flex flex-col"
          >
            {activeTab?.target === '__NEW__' ? (
              <NewTabPicker
                treeNodes={treeNodes}
                onOpenPage={(pageId) => navigateInActiveTab(pageId)}
                onCreatePage={(initialTitle) => {
                  void handleCreatePage(null, initialTitle || '');
                }}
                onOpenTemplates={() => setTemplatesOpen(true)}
              />
            ) : activeTab?.target === '__HOME__' ? (
              <HomeView
                workspaceName={workspaceMeta?.name || 'My Workspace'}
                treeNodes={treeNodes}
                timetable={workspaceMeta?.timetable}
                onOpenPage={(pageId, options) =>
                  handleNavigateTarget(pageId, options)
                }
                onOpenTimetable={() => handleNavigateTarget('__TIMETABLE__')}
                onOpenLectureNote={(slot) => {
                  void handleOpenLectureNote(slot);
                }}
                onCreatePage={() => {
                  void handleCreatePage(null);
                }}
              />
            ) : activeTab?.target === '__TIMETABLE__' ? (
              <TimetableView
                timetable={workspaceMeta?.timetable}
                treeNodes={treeNodes}
                onChangeTimetable={handleUpdateTimetable}
                onOpenLectureNote={(slot) => {
                  void handleOpenLectureNote(slot);
                }}
              />
            ) : activePage ? (
              <main
                className={`flex-1 pb-32 ${getPageFontClass(activePrefs.font)} ${
                  activePrefs.smallText ? 'noteforge-small-text' : ''
                }`}
              >
                <PageHeader
                  title={activePage.title}
                  icon={activePage.icon}
                  cover={activePage.cover}
                  prefs={activePrefs}
                  onChangeTitle={(nextTitle) => {
                    if (activePrefs.locked) return;
                    setActivePage((prev) =>
                      prev ? { ...prev, title: nextTitle } : prev
                    );
                    setTreeNodes((prev) =>
                      prev.map((n) =>
                        n.id === activePage.id ? { ...n, title: nextTitle } : n
                      )
                    );
                    document.title = nextTitle.trim() || 'Untitled';
                    scheduleDebouncedSave(activePage.id, { title: nextTitle });
                  }}
                  onChangeIcon={(nextIcon) => {
                    if (activePrefs.locked) return;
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
                    if (activePrefs.locked) return;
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

                <div
                  className={
                    activePrefs.fullWidth || activePage.pageType === 'database'
                      ? 'max-w-full px-8 sm:px-14'
                      : 'max-w-[720px] mx-auto px-6 sm:px-12'
                  }
                >
                  {activePage.pageType === 'database' && activePage.database ? (
                    <DatabaseWorkspaceView
                      pageId={activePage.id}
                      pageTitle={activePage.title}
                      pageIcon={activePage.icon}
                      database={activePage.database}
                      treeNodes={treeNodes}
                      readOnly={activePrefs.locked}
                      onChangeDatabase={(nextDb) => {
                        void handleUpdateDatabase(nextDb);
                      }}
                      onOpenRowAsFullPage={(row, props) => {
                        void handleOpenRowAsFullPage(row, props);
                      }}
                    />
                  ) : (
                    <NoteEditor
                      key={`${activePage.id}:${editorRevision}`}
                      pageId={activePage.id}
                      initialContent={activePage.content}
                      treeNodes={treeNodes}
                      readOnly={activePrefs.locked}
                      spellcheck={activePrefs.spellcheck !== false}
                      editorRefOut={editorFocusRef}
                      onCreateDatabase={() => {
                        void handleCreateDatabase(activePage.id);
                      }}
                      onContentChange={(nextDoc) => {
                        if (activePrefs.locked) return;
                        setActivePage((prev) =>
                          prev ? { ...prev, content: nextDoc } : prev
                        );
                        scheduleDebouncedSave(activePage.id, { content: nextDoc });
                      }}
                    />
                  )}
                </div>

                <BacklinksPanel
                  activePageId={activePage.id}
                  treeNodes={treeNodes}
                  fullWidth={activePrefs.fullWidth}
                  onNavigatePage={(id, options) => handleNavigateTarget(id, options)}
                />
              </main>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-12 text-center">
                <p className="text-sm text-textSecondary mb-3">No page open</p>
                <button
                  type="button"
                  onClick={() => {
                    void handleCreatePage(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-hover hover:bg-borderSubtle text-textPrimary text-xs font-medium transition"
                >
                  <FilePlus2 className="w-3.5 h-3.5 text-textSecondary" />
                  <span>+ New page</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right-side Comments Drawer */}
        {activePage && (
          <CommentsDrawer
            open={commentsOpen}
            comments={activePage.comments ?? []}
            onChangeComments={(next) => {
              void handleChangeComments(next);
            }}
            onClose={() => setCommentsOpen(false)}
          />
        )}

        {/* Right-side Local Version History Drawer */}
        {activePage && (
          <HistoryDrawer
            open={historyOpen}
            currentTitle={activePage.title}
            currentWordCount={activeWordCount}
            history={activePage.history ?? []}
            onRestoreSnapshot={(snap) => {
              void handleRestoreSnapshot(snap);
            }}
            onClose={() => setHistoryOpen(false)}
          />
        )}

        {/* Templates Gallery Modal */}
        <TemplatesModal
          open={templatesOpen}
          customTemplates={workspaceMeta?.templates ?? []}
          onUseTemplate={(tpl) => {
            void handleUseTemplate(tpl);
          }}
          onDeleteTemplate={handleDeleteTemplate}
          onClose={() => setTemplatesOpen(false)}
        />

        {/* Flashcard Study Mode Modal */}
        <FlashcardsModal
          open={flashcardsOpen}
          pageTitle={activePage?.title || 'Untitled'}
          content={activePage?.content}
          onClose={() => setFlashcardsOpen(false)}
        />

        {/* Quick Find & Command Palette Modal (Ctrl+P / Ctrl+K) */}
        <QuickFindModal
          open={searchOpen}
          treeNodes={treeNodes}
          activePageId={activePage?.id ?? null}
          activePage={activePage}
          commands={paletteCommands}
          onClose={() => setSearchOpen(false)}
          onSelectPage={(id, options) => {
            handleNavigateTarget(id, options);
          }}
          onCreatePageWithTitle={(initialTitle, options) => {
            void handleCreatePage(null, initialTitle, Boolean(options?.newTab));
          }}
        />

        {/* Notion 2-Column Settings Modal */}
        <SettingsModal
          open={settingsOpen}
          meta={workspaceMeta}
          theme={theme}
          onChangeTheme={handleChangeTheme}
          onUpdateMeta={handleUpdateWorkspaceMeta}
          onOpenImportModal={() => setImportOpen(true)}
          onWorkspaceImported={handleReloadFullWorkspace}
          onWorkspaceReset={handleWorkspaceReset}
          onClose={() => setSettingsOpen(false)}
        />

        {/* Notion / Markdown / CSV Importer Modal */}
        <ImportModal
          open={importOpen}
          treeNodes={treeNodes}
          onImportComplete={async (summary) => {
            const refreshedTree = await storage.getTree();
            setTreeNodes(refreshedTree.nodes);
            showToast(
              `Imported ${summary.pagesImported} page${summary.pagesImported === 1 ? '' : 's'}${
                summary.assetsUploaded > 0 ? ` • ${summary.assetsUploaded} assets` : ''
              }`
            );
          }}
          onOpenPage={(pageId) => handleNavigateTarget(pageId)}
          onClose={() => setImportOpen(false)}
        />

        {/* Trash Modal */}
        <TrashModal
          open={trashOpen}
          treeNodes={treeNodes}
          onRestorePage={(id) => {
            void handleRestorePage(id);
          }}
          onPermanentDeletePage={(id) => {
            void handlePermanentDelete(id);
          }}
          onEmptyTrash={() => {
            void handleEmptyTrash();
          }}
          onClose={() => setTrashOpen(false)}
        />

        {/* Move Page to Parent Modal */}
        <MoveToModal
          pageId={moveToPageId}
          treeNodes={treeNodes}
          onMoveTo={(id, nextParentId) => {
            const targetSiblings = treeNodes.filter(
              (n) => !n.isTrashed && n.parentId === nextParentId && n.id !== id
            );
            void handleMovePage(id, nextParentId, targetSiblings.length);
          }}
          onClose={() => setMoveToPageId(null)}
        />

        {/* Lightbox */}
        <ImageLightboxModal
          src={lightbox.src}
          caption={lightbox.caption}
          onClose={() => setLightbox({ src: null })}
        />

        {/* Subtle Fallback Toast (only shown on special views without TopBar) */}
        {toastMessage &&
          (activeTab?.target === '__NEW__' ||
            activeTab?.target === '__HOME__' ||
            activeTab?.target === '__TIMETABLE__' ||
            focusMode) && (
          <div className="no-print nf-island fixed top-3 left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 rounded-full notion-popover text-xs font-medium text-textPrimary flex items-center gap-2">
            <span>{toastMessage}</span>
          </div>
        )}
      </div>
    </WorkspaceProvider>
  );
};

export default WorkspaceApp;
