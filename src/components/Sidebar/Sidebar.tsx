import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CalendarDays,
  ChevronRight,
  Copy,
  Database,
  ExternalLink,
  FolderInput,
  Home,
  LayoutTemplate,
  MoreHorizontal,
  PanelLeftClose,
  Pencil,
  Plus,
  Search,
  Settings,
  Star,
  StarOff,
  Trash2,
  Upload,
} from 'lucide-react';
import type { TreeNodeMeta } from '../../../shared/types';
import { PageIconView } from '../Common/PageIconView';

type DropZonePosition = 'before' | 'inside' | 'after';

export const Sidebar: React.FC<{
  collapsed: boolean;
  workspaceName: string;
  treeNodes: TreeNodeMeta[];
  activeTarget: string | null;
  onCollapse: () => void;
  onRenameWorkspace: (name: string) => void;
  onSelectHome: (options?: { newTab?: boolean }) => void;
  onSelectTimetable: (options?: { newTab?: boolean }) => void;
  onSelectPage: (pageId: string, options?: { newTab?: boolean }) => void;
  onCreatePage: (parentId: string | null) => void;
  onCreateDatabase: (parentId: string | null) => void;
  onRenamePage: (pageId: string, newTitle: string) => void;
  onToggleFavorite: (pageId: string, nextFavorite: boolean) => void;
  onDuplicatePage: (pageId: string) => void;
  onOpenMoveToModal: (pageId: string) => void;
  onMovePage: (
    pageId: string,
    newParentId: string | null,
    newIndex: number
  ) => void;
  onTrashPage: (pageId: string) => void;
  onOpenSearch: () => void;
  onOpenTemplates: () => void;
  onOpenImport: () => void;
  onOpenSettings: () => void;
  onOpenTrash: () => void;
}> = ({
  collapsed,
  workspaceName,
  treeNodes,
  activeTarget,
  onCollapse,
  onRenameWorkspace,
  onSelectHome,
  onSelectTimetable,
  onSelectPage,
  onCreatePage,
  onCreateDatabase,
  onRenamePage,
  onToggleFavorite,
  onDuplicatePage,
  onOpenMoveToModal,
  onMovePage,
  onTrashPage,
  onOpenSearch,
  onOpenTemplates,
  onOpenImport,
  onOpenSettings,
  onOpenTrash,
}) => {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [editingWorkspaceName, setEditingWorkspaceName] = useState(false);
  const [workspaceDraft, setWorkspaceDraft] = useState(workspaceName);

  // menuKey distinguishes 'fav:<id>' vs 'tree:<id>' so menus don't collide
  const [contextMenuKey, setContextMenuKey] = useState<string | null>(null);
  const [contextMenuPos, setContextMenuPos] = useState<{
    top?: number;
    bottom?: number;
    left: number;
  } | null>(null);
  const [renamingKey, setRenamingKey] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    id: string;
    zone: DropZonePosition;
  } | null>(null);

  const contextMenuRef = useRef<HTMLDivElement>(null);
  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);

  const closeContextMenu = () => {
    setContextMenuKey(null);
    setContextMenuPos(null);
    menuTriggerRef.current = null;
  };

  useEffect(() => {
    setWorkspaceDraft(workspaceName);
  }, [workspaceName]);

  const activeNodes = useMemo(
    () => treeNodes.filter((n) => !n.isTrashed),
    [treeNodes]
  );

  const trashedCount = useMemo(
    () => treeNodes.filter((n) => n.isTrashed).length,
    [treeNodes]
  );

  const favoriteNodes = useMemo(
    () =>
      activeNodes
        .filter((n) => n.isFavorite)
        .sort((a, b) => a.order - b.order),
    [activeNodes]
  );

  const childrenByParent = useMemo(() => {
    const map = new Map<string | null, TreeNodeMeta[]>();
    for (const node of activeNodes) {
      const key = node.parentId ?? null;
      const list = map.get(key) ?? [];
      list.push(node);
      map.set(key, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.order - b.order);
    }
    return map;
  }, [activeNodes]);

  // Auto-expand ancestors of active page
  useEffect(() => {
    if (!activeTarget || activeTarget.startsWith('__')) return;
    const nodeMap = new Map(activeNodes.map((n) => [n.id, n]));
    const updates: Record<string, boolean> = {};
    let cursor = nodeMap.get(activeTarget)?.parentId ?? null;
    let guard = 0;
    while (cursor && guard < 20) {
      updates[cursor] = true;
      cursor = nodeMap.get(cursor)?.parentId ?? null;
      guard++;
    }
    if (Object.keys(updates).length > 0) {
      setExpandedIds((prev) => ({ ...prev, ...updates }));
    }
  }, [activeTarget, activeNodes]);

  useEffect(() => {
    if (!contextMenuKey) return;
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        contextMenuRef.current &&
        !contextMenuRef.current.contains(target) &&
        !(menuTriggerRef.current && menuTriggerRef.current.contains(target))
      ) {
        closeContextMenu();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeContextMenu();
    };
    const onResize = () => closeContextMenu();
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, [contextMenuKey]);

  const isDescendant = (sourceId: string, candidateId: string): boolean => {
    if (sourceId === candidateId) return true;
    const map = new Map(activeNodes.map((n) => [n.id, n]));
    let cursor = map.get(candidateId)?.parentId ?? null;
    let guard = 0;
    while (cursor && guard < 30) {
      if (cursor === sourceId) return true;
      cursor = map.get(cursor)?.parentId ?? null;
      guard++;
    }
    return false;
  };

  const commitWorkspaceRename = () => {
    const clean = workspaceDraft.trim() || 'My Workspace';
    onRenameWorkspace(clean);
    setEditingWorkspaceName(false);
  };

  const commitPageRename = (pageId: string) => {
    onRenamePage(pageId, renameDraft.trim());
    setRenamingKey(null);
  };

  const handleDropOnNode = (
    e: React.DragEvent,
    targetNode: TreeNodeMeta,
    zone: DropZonePosition
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const sourceId = draggingId || e.dataTransfer.getData('text/plain');
    setDraggingId(null);
    setDropTarget(null);

    if (!sourceId || sourceId === targetNode.id) return;
    if (isDescendant(sourceId, targetNode.id)) return;

    if (zone === 'inside') {
      const existingKids = childrenByParent.get(targetNode.id) ?? [];
      setExpandedIds((prev) => ({ ...prev, [targetNode.id]: true }));
      onMovePage(sourceId, targetNode.id, existingKids.length);
      return;
    }

    const parentId = targetNode.parentId ?? null;
    const siblings = (childrenByParent.get(parentId) ?? []).filter(
      (s) => s.id !== sourceId
    );
    const targetIdx = siblings.findIndex((s) => s.id === targetNode.id);
    const insertIndex =
      zone === 'before' ? Math.max(0, targetIdx) : targetIdx + 1;
    onMovePage(sourceId, parentId, insertIndex);
  };

  const renderContextMenu = (
    node: TreeNodeMeta,
    menuKey: string
  ): React.ReactNode => {
    if (contextMenuKey !== menuKey || !contextMenuPos) return null;
    const isFav = Boolean(node.isFavorite);

    return createPortal(
      <div
        ref={contextMenuRef}
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'fixed',
          top: contextMenuPos.top,
          bottom: contextMenuPos.bottom,
          left: contextMenuPos.left,
          zIndex: 9999,
        }}
        className="w-48 rounded-lg notion-popover p-1 text-xs font-normal text-textPrimary select-none"
      >
        <button
          type="button"
          onClick={() => {
            closeContextMenu();
            onToggleFavorite(node.id, !isFav);
          }}
          className="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-hover text-left transition"
        >
          {isFav ? (
            <>
              <StarOff className="w-3.5 h-3.5 text-textMuted" />
              <span>Remove from Favorites</span>
            </>
          ) : (
            <>
              <Star className="w-3.5 h-3.5 text-textMuted" />
              <span>Add to Favorites</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            closeContextMenu();
            onSelectPage(node.id, { newTab: true });
          }}
          className="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-hover text-left transition"
        >
          <ExternalLink className="w-3.5 h-3.5 text-textMuted" />
          <span>Open in new tab</span>
        </button>

        <div className="my-1 border-t border-borderSubtle" />

        <button
          type="button"
          onClick={() => {
            closeContextMenu();
            setRenameDraft(node.title || '');
            setRenamingKey(menuKey);
          }}
          className="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-hover text-left transition"
        >
          <Pencil className="w-3.5 h-3.5 text-textMuted" />
          <span>Rename</span>
        </button>

        <button
          type="button"
          onClick={() => {
            closeContextMenu();
            onDuplicatePage(node.id);
          }}
          className="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-hover text-left transition"
        >
          <Copy className="w-3.5 h-3.5 text-textMuted" />
          <span>Duplicate</span>
        </button>

        <button
          type="button"
          onClick={() => {
            closeContextMenu();
            onOpenMoveToModal(node.id);
          }}
          className="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-hover text-left transition"
        >
          <FolderInput className="w-3.5 h-3.5 text-textMuted" />
          <span>Move to...</span>
        </button>

        <div className="my-1 border-t border-borderSubtle" />

        <button
          type="button"
          onClick={() => {
            closeContextMenu();
            onTrashPage(node.id);
          }}
          className="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-hover text-red-400 text-left transition"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Delete</span>
        </button>
      </div>,
      document.body
    );
  };

  const renderTreeItem = (
    node: TreeNodeMeta,
    depth: number,
    sectionPrefix: 'tree' | 'fav'
  ): React.ReactNode => {
    const children =
      sectionPrefix === 'tree' ? childrenByParent.get(node.id) ?? [] : [];
    const hasChildren = children.length > 0;
    const isExpanded = Boolean(expandedIds[node.id]);
    const isActive = activeTarget === node.id;
    const rowKey = `${sectionPrefix}:${node.id}`;
    const isRenaming = renamingKey === rowKey;
    const isDropHere =
      sectionPrefix === 'tree' && dropTarget?.id === node.id
        ? dropTarget.zone
        : null;

    return (
      <div key={rowKey} className="select-none">
        <div
          draggable={sectionPrefix === 'tree' && !isRenaming}
          onDragStart={(e) => {
            if (sectionPrefix !== 'tree') return;
            setDraggingId(node.id);
            e.dataTransfer.setData('text/plain', node.id);
            e.dataTransfer.effectAllowed = 'move';
          }}
          onDragEnd={() => {
            setDraggingId(null);
            setDropTarget(null);
          }}
          onDragOver={(e) => {
            if (sectionPrefix !== 'tree') return;
            e.preventDefault();
            e.stopPropagation();
            if (!draggingId || isDescendant(draggingId, node.id)) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const relY = (e.clientY - rect.top) / rect.height;
            const zone: DropZonePosition =
              relY < 0.25 ? 'before' : relY > 0.75 ? 'after' : 'inside';
            setDropTarget({ id: node.id, zone });
          }}
          onDragLeave={() => {
            if (dropTarget?.id === node.id) {
              setDropTarget(null);
            }
          }}
          onDrop={(e) => {
            if (sectionPrefix === 'tree' && dropTarget?.id === node.id) {
              handleDropOnNode(e, node, dropTarget.zone);
            }
          }}
          onClick={(e) => {
            if (!isRenaming) {
              onSelectPage(node.id, { newTab: e.ctrlKey || e.metaKey });
            }
          }}
          onAuxClick={(e) => {
            if (e.button === 1 && !isRenaming) {
              e.preventDefault();
              onSelectPage(node.id, { newTab: true });
            }
          }}
          style={{ paddingLeft: `${depth * 12 + 6}px` }}
          className={`group/row relative min-w-0 flex items-center gap-1 pr-1.5 py-[5px] rounded-md text-[13px] cursor-pointer transition-colors duration-150 ${
            isActive
              ? 'nf-sidebar-active-rail bg-hover text-textPrimary font-medium'
              : 'text-textSecondary hover:bg-hover/80 hover:text-textPrimary'
          } ${
            isDropHere === 'inside'
              ? 'bg-accent/15 ring-1 ring-accent'
              : ''
          }`}
        >
          {isDropHere === 'before' && (
            <div className="absolute left-1.5 right-1.5 -top-[1px] h-[2px] bg-accent rounded-full pointer-events-none" />
          )}
          {isDropHere === 'after' && (
            <div className="absolute left-1.5 right-1.5 -bottom-[1px] h-[2px] bg-accent rounded-full pointer-events-none" />
          )}

          {sectionPrefix === 'tree' ? (
            <button
              type="button"
              aria-label={isExpanded ? 'Collapse' : 'Expand'}
              onClick={(e) => {
                e.stopPropagation();
                setExpandedIds((prev) => ({
                  ...prev,
                  [node.id]: !prev[node.id],
                }));
              }}
              className="w-4 h-4 rounded flex items-center justify-center text-textMuted hover:text-textPrimary hover:bg-active/60 transition shrink-0"
            >
              <ChevronRight
                className={`w-3 h-3 transition-transform duration-150 ${
                  hasChildren ? 'opacity-100' : 'opacity-0 group-hover/row:opacity-45'
                } ${isExpanded && hasChildren ? 'rotate-90' : ''}`}
              />
            </button>
          ) : (
            <span className="w-1.5 shrink-0" />
          )}

          <PageIconView
            icon={node.icon || (node.pageType === 'database' ? 'eng:database:gray' : '')}
            size="sm"
            className={isActive ? 'text-textPrimary' : 'text-textMuted'}
          />

          {isRenaming ? (
            <input
              type="text"
              value={renameDraft}
              autoFocus
              placeholder="Untitled"
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setRenameDraft(e.target.value)}
              onBlur={() => commitPageRename(node.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitPageRename(node.id);
                } else if (e.key === 'Escape') {
                  setRenamingKey(null);
                }
              }}
              className="flex-1 min-w-0 ml-1 px-1.5 py-0.5 rounded bg-canvas border border-accent text-xs text-textPrimary focus:outline-none"
            />
          ) : (
            <span className="flex-1 min-w-0 truncate ml-1">
              {node.title?.trim() || 'Untitled'}
            </span>
          )}

          {!isRenaming && (
            <div
              className={`flex items-center gap-0.5 shrink-0 transition-opacity ${
                contextMenuKey === rowKey
                  ? 'opacity-100'
                  : 'opacity-0 group-hover/row:opacity-100'
              }`}
            >
              <div className="relative">
                <button
                  type="button"
                  title="More actions"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (contextMenuKey === rowKey) {
                      closeContextMenu();
                      return;
                    }
                    const rect = e.currentTarget.getBoundingClientRect();
                    const menuWidth = 192;
                    const estimatedHeight = 250;
                    const spaceBelow = window.innerHeight - rect.bottom;
                    const openUpward =
                      spaceBelow < estimatedHeight && rect.top > estimatedHeight;
                    const left = Math.max(
                      8,
                      Math.min(rect.left, window.innerWidth - menuWidth - 8)
                    );
                    menuTriggerRef.current = e.currentTarget;
                    setContextMenuPos(
                      openUpward
                        ? { bottom: window.innerHeight - rect.top + 4, left }
                        : { top: rect.bottom + 4, left }
                    );
                    setContextMenuKey(rowKey);
                  }}
                  className="p-0.5 rounded hover:bg-active text-textMuted hover:text-textPrimary transition"
                >
                  <MoreHorizontal className="w-3.5 h-3.5" />
                </button>

                {renderContextMenu(node, rowKey)}
              </div>

              {sectionPrefix === 'tree' && (
                <button
                  type="button"
                  title="Add a page inside"
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpandedIds((prev) => ({ ...prev, [node.id]: true }));
                    onCreatePage(node.id);
                  }}
                  className="p-0.5 rounded hover:bg-active text-textMuted hover:text-textPrimary transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {sectionPrefix === 'tree' && isExpanded && hasChildren && (
          <div className="mt-0.5">
            {children.map((child) => renderTreeItem(child, depth + 1, 'tree'))}
          </div>
        )}
      </div>
    );
  };

  if (collapsed) return null;

  const rootNodes = childrenByParent.get(null) ?? [];
  const initialLetter = (workspaceName.trim()[0] || 'M').toUpperCase();

  return (
    <aside className="no-print w-60 shrink-0 h-screen bg-sidebar border-r border-borderSubtle flex flex-col overflow-x-hidden select-none z-30">
      {/* Top: Workspace Icon + Editable Workspace Name + Collapse Button */}
      <div className="group/ws h-11 px-2.5 flex items-center justify-between gap-1 shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1 px-1 py-1 rounded-md hover:bg-hover transition">
          <div className="w-5 h-5 rounded bg-hover border border-borderSubtle flex items-center justify-center text-[11px] font-semibold text-textSecondary shrink-0">
            {initialLetter}
          </div>

          {editingWorkspaceName ? (
            <input
              type="text"
              value={workspaceDraft}
              autoFocus
              onChange={(e) => setWorkspaceDraft(e.target.value)}
              onBlur={commitWorkspaceRename}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitWorkspaceRename();
                } else if (e.key === 'Escape') {
                  setWorkspaceDraft(workspaceName);
                  setEditingWorkspaceName(false);
                }
              }}
              className="flex-1 min-w-0 px-1.5 py-0.5 rounded bg-canvas border border-accent text-xs text-textPrimary focus:outline-none"
            />
          ) : (
            <button
              type="button"
              title="Click to rename workspace"
              onClick={() => setEditingWorkspaceName(true)}
              className="flex-1 min-w-0 text-left text-[13px] font-medium text-textPrimary truncate"
            >
              {workspaceName || 'My Workspace'}
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onCollapse}
          title="Close sidebar (Ctrl+\)"
          className="p-1 rounded-md text-textMuted hover:text-textPrimary hover:bg-hover transition shrink-0"
        >
          <PanelLeftClose className="w-4 h-4" />
        </button>
      </div>

      {/* Quiet Utility Links: Search & Home */}
      <div className="px-2 pb-2 space-y-0.5 shrink-0">
        <button
          type="button"
          onClick={onOpenSearch}
          className="w-full flex items-center justify-between px-2 py-[5px] rounded-md text-[13px] text-textSecondary hover:text-textPrimary hover:bg-hover transition"
        >
          <span className="inline-flex items-center gap-2">
            <Search className="w-4 h-4 text-textMuted" />
            <span>Search</span>
          </span>
          <span className="text-[11px] text-textMuted">Ctrl+K</span>
        </button>

        <button
          type="button"
          onClick={(e) => onSelectHome({ newTab: e.ctrlKey || e.metaKey })}
          onAuxClick={(e) => {
            if (e.button === 1) {
              e.preventDefault();
              onSelectHome({ newTab: true });
            }
          }}
          className={`w-full flex items-center gap-2 px-2 py-[5px] rounded-md text-[13px] transition-colors duration-150 ${
            activeTarget === '__HOME__'
              ? 'nf-sidebar-active-rail bg-hover text-textPrimary font-medium'
              : 'text-textSecondary hover:text-textPrimary hover:bg-hover'
          }`}
        >
          <Home className="w-4 h-4 text-textMuted" />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={(e) => onSelectTimetable({ newTab: e.ctrlKey || e.metaKey })}
          onAuxClick={(e) => {
            if (e.button === 1) {
              e.preventDefault();
              onSelectTimetable({ newTab: true });
            }
          }}
          className={`w-full flex items-center gap-2 px-2 py-[5px] rounded-md text-[13px] transition-colors duration-150 ${
            activeTarget === '__TIMETABLE__'
              ? 'nf-sidebar-active-rail bg-hover text-textPrimary font-medium'
              : 'text-textSecondary hover:text-textPrimary hover:bg-hover'
          }`}
        >
          <CalendarDays className="w-4 h-4 text-textMuted" />
          <span>Timetable</span>
        </button>
      </div>

      {/* Scrollable Favorites + Private Page Tree */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const sourceId = draggingId || e.dataTransfer.getData('text/plain');
          setDraggingId(null);
          setDropTarget(null);
          if (sourceId) {
            onMovePage(sourceId, null, rootNodes.length);
          }
        }}
        onScroll={() => {
          if (contextMenuKey) closeContextMenu();
        }}
        className="flex-1 overflow-y-auto overflow-x-hidden px-2 py-1 space-y-4"
      >
        {/* Favorites Section */}
        {favoriteNodes.length > 0 && (
          <div className="space-y-0.5">
            <div className="px-2 py-1 text-[11px] font-medium text-textMuted">
              Favorites
            </div>
            {favoriteNodes.map((fav) => renderTreeItem(fav, 0, 'fav'))}
          </div>
        )}

        {/* Private Section with Explicit '+' Button on Header Row */}
        <div className="space-y-0.5">
          <div className="group/priv px-2 py-1 flex items-center justify-between">
            <span className="text-[11px] font-medium text-textMuted">
              Private
            </span>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => onCreateDatabase(null)}
                title="Add a database"
                aria-label="Create new database"
                className="p-0.5 rounded text-textMuted hover:text-textPrimary hover:bg-hover transition"
              >
                <Database className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onCreatePage(null)}
                title="Add a page"
                aria-label="Create new top-level page"
                className="p-0.5 rounded text-textMuted hover:text-textPrimary hover:bg-hover transition"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {rootNodes.map((node) => renderTreeItem(node, 0, 'tree'))}

          {rootNodes.length === 0 && (
            <button
              type="button"
              onClick={() => onCreatePage(null)}
              className="w-full flex items-center gap-1.5 px-2 py-1.5 rounded-md text-left text-xs text-textMuted hover:text-textSecondary hover:bg-hover transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New page</span>
            </button>
          )}
        </div>
      </div>

      {/* Quiet Bottom Links: Templates, Import, Settings & Trash */}
      <div className="p-2 border-t border-borderSubtle space-y-0.5 shrink-0">
        <button
          type="button"
          onClick={onOpenTemplates}
          className="w-full flex items-center gap-2 px-2 py-[5px] rounded-md text-[13px] text-textSecondary hover:text-textPrimary hover:bg-hover transition"
        >
          <LayoutTemplate className="w-4 h-4 text-textMuted" />
          <span>Templates</span>
        </button>

        <button
          type="button"
          onClick={onOpenImport}
          className="w-full flex items-center gap-2 px-2 py-[5px] rounded-md text-[13px] text-textSecondary hover:text-textPrimary hover:bg-hover transition"
        >
          <Upload className="w-4 h-4 text-textMuted" />
          <span>Import</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full flex items-center gap-2 px-2 py-[5px] rounded-md text-[13px] text-textSecondary hover:text-textPrimary hover:bg-hover transition"
        >
          <Settings className="w-4 h-4 text-textMuted" />
          <span>Settings</span>
        </button>

        <button
          type="button"
          onClick={onOpenTrash}
          className="w-full flex items-center justify-between px-2 py-[5px] rounded-md text-[13px] text-textSecondary hover:text-textPrimary hover:bg-hover transition"
        >
          <span className="inline-flex items-center gap-2">
            <Trash2 className="w-4 h-4 text-textMuted" />
            <span>Trash</span>
          </span>
          {trashedCount > 0 && (
            <span className="text-[11px] text-textMuted">{trashedCount}</span>
          )}
        </button>
      </div>
    </aside>
  );
};
