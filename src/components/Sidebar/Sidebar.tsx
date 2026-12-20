import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ChevronRight,
  Copy,
  FileDown,
  MoreHorizontal,
  PanelLeftClose,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import type { TreeNodeMeta } from '../../../shared/types';
import { PageIconView } from '../Common/PageIconView';

type DropZonePosition = 'before' | 'inside' | 'after';

export const Sidebar: React.FC<{
  collapsed: boolean;
  treeNodes: TreeNodeMeta[];
  activePageId: string | null;
  onCollapse: () => void;
  onSelectPage: (pageId: string, options?: { newTab?: boolean }) => void;
  onCreatePage: (parentId: string | null) => void;
  onRenamePage: (pageId: string, newTitle: string) => void;
  onDuplicatePage: (pageId: string) => void;
  onExportPdfPage: (pageId: string, title: string) => void;
  onMovePage: (pageId: string, newParentId: string | null, newIndex: number) => void;
  onTrashPage: (pageId: string) => void;
  onRestorePage: (pageId: string) => void;
  onPermanentDeletePage: (pageId: string) => void;
  onEmptyTrash: () => void;
  onOpenSearch: () => void;
  onDownloadBackup: () => void;
}> = ({
  collapsed,
  treeNodes,
  activePageId,
  onCollapse,
  onSelectPage,
  onCreatePage,
  onRenamePage,
  onDuplicatePage,
  onExportPdfPage,
  onMovePage,
  onTrashPage,
  onRestorePage,
  onPermanentDeletePage,
  onEmptyTrash,
  onOpenSearch,
  onDownloadBackup,
}) => {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [contextMenuId, setContextMenuId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    id: string;
    zone: DropZonePosition;
  } | null>(null);

  const [trashOpen, setTrashOpen] = useState(false);
  const [trashFilter, setTrashFilter] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);

  const contextMenuRef = useRef<HTMLDivElement>(null);
  const trashDrawerRef = useRef<HTMLDivElement>(null);

  const activeNodes = useMemo(
    () => treeNodes.filter((n) => !n.isTrashed),
    [treeNodes]
  );
  const trashedNodes = useMemo(
    () =>
      treeNodes
        .filter((n) => n.isTrashed)
        .sort((a, b) => (b.trashedAt || '').localeCompare(a.trashedAt || '')),
    [treeNodes]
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

  // Auto-expand ancestor chain of activePageId
  useEffect(() => {
    if (!activePageId) return;
    const nodeMap = new Map(activeNodes.map((n) => [n.id, n]));
    const updates: Record<string, boolean> = {};
    let cursor = nodeMap.get(activePageId)?.parentId ?? null;
    let guard = 0;
    while (cursor && guard < 20) {
      updates[cursor] = true;
      cursor = nodeMap.get(cursor)?.parentId ?? null;
      guard++;
    }
    if (Object.keys(updates).length > 0) {
      setExpandedIds((prev) => ({ ...prev, ...updates }));
    }
  }, [activePageId, activeNodes]);

  useEffect(() => {
    if (!contextMenuId) return;
    const onOutside = (e: MouseEvent) => {
      if (
        contextMenuRef.current &&
        !contextMenuRef.current.contains(e.target as Node)
      ) {
        setContextMenuId(null);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [contextMenuId]);

  useEffect(() => {
    if (!trashOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (
        trashDrawerRef.current &&
        !trashDrawerRef.current.contains(e.target as Node)
      ) {
        setTrashOpen(false);
        setConfirmDeleteId(null);
        setConfirmEmptyTrash(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [trashOpen]);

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

  const commitRename = (pageId: string) => {
    const clean = renameDraft.trim() || 'Untitled';
    onRenamePage(pageId, clean);
    setRenamingId(null);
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

  const renderTreeItem = (node: TreeNodeMeta, depth: number): React.ReactNode => {
    const children = childrenByParent.get(node.id) ?? [];
    const hasChildren = children.length > 0;
    const isExpanded = Boolean(expandedIds[node.id]);
    const isActive = activePageId === node.id;
    const isRenaming = renamingId === node.id;
    const isDropHere = dropTarget?.id === node.id ? dropTarget.zone : null;

    return (
      <div key={node.id} className="select-none">
        <div
          draggable={!isRenaming}
          onDragStart={(e) => {
            setDraggingId(node.id);
            e.dataTransfer.setData('text/plain', node.id);
            e.dataTransfer.effectAllowed = 'move';
          }}
          onDragEnd={() => {
            setDraggingId(null);
            setDropTarget(null);
          }}
          onDragOver={(e) => {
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
            if (dropTarget?.id === node.id) {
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
          style={{ paddingLeft: `${depth * 14 + 8}px` }}
          className={`group/row relative flex items-center gap-1 pr-1.5 py-1.5 rounded-lg text-xs cursor-pointer transition ${
            isActive
              ? 'bg-hover text-textPrimary font-medium'
              : 'text-textSecondary hover:bg-hover/65 hover:text-textPrimary'
          } ${
            isDropHere === 'inside'
              ? 'ring-1 ring-accent bg-accent/15'
              : ''
          }`}
        >
          {isDropHere === 'before' && (
            <div className="absolute left-2 right-2 top-0 h-0.5 bg-accent rounded-full" />
          )}
          {isDropHere === 'after' && (
            <div className="absolute left-2 right-2 bottom-0 h-0.5 bg-accent rounded-full" />
          )}

          {/* Expand / Collapse Chevron */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setExpandedIds((prev) => ({
                ...prev,
                [node.id]: !prev[node.id],
              }));
            }}
            className={`w-4 h-4 rounded flex items-center justify-center hover:bg-borderSubtle/60 transition shrink-0 ${
              hasChildren ? 'opacity-100' : 'opacity-0 group-hover/row:opacity-40'
            }`}
          >
            <ChevronRight
              className={`w-3.5 h-3.5 transition-transform duration-150 ${
                isExpanded && hasChildren ? 'rotate-90' : ''
              }`}
            />
          </button>

          {/* Icon */}
          <PageIconView
            icon={node.icon}
            size="sm"
            className={isActive ? 'text-accent' : 'text-textSecondary'}
          />

          {/* Title or Inline Rename Input */}
          {isRenaming ? (
            <input
              type="text"
              value={renameDraft}
              autoFocus
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setRenameDraft(e.target.value)}
              onBlur={() => commitRename(node.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitRename(node.id);
                } else if (e.key === 'Escape') {
                  setRenamingId(null);
                }
              }}
              className="flex-1 min-w-0 px-1.5 py-0.5 rounded bg-canvas border border-accent text-xs text-textPrimary focus:outline-none"
            />
          ) : (
            <span className="flex-1 truncate ml-1">
              {node.title || 'Untitled'}
            </span>
          )}

          {/* Hover Quick Actions: '⋮' menu & '+' sub-page */}
          {!isRenaming && (
            <div
              className={`flex items-center gap-0.5 shrink-0 transition-opacity ${
                contextMenuId === node.id
                  ? 'opacity-100'
                  : 'opacity-0 group-hover/row:opacity-100'
              }`}
            >
              <div
                className="relative"
                ref={contextMenuId === node.id ? contextMenuRef : undefined}
              >
                <button
                  type="button"
                  title="Page options"
                  onClick={(e) => {
                    e.stopPropagation();
                    setContextMenuId((prev) =>
                      prev === node.id ? null : node.id
                    );
                  }}
                  className="p-1 rounded hover:bg-borderSubtle/70 text-textMuted hover:text-textPrimary"
                >
                  <MoreHorizontal className="w-3.5 h-3.5" />
                </button>

                {contextMenuId === node.id && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute left-0 top-full mt-1 z-50 w-44 rounded-xl bg-elevated border border-borderStrong shadow-2xl p-1 text-xs font-normal"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setContextMenuId(null);
                        setRenameDraft(node.title || '');
                        setRenamingId(node.id);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-textPrimary hover:bg-hover transition"
                    >
                      <Pencil className="w-3.5 h-3.5 text-textSecondary" />
                      <span>Rename</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setContextMenuId(null);
                        onDuplicatePage(node.id);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-textPrimary hover:bg-hover transition"
                    >
                      <Copy className="w-3.5 h-3.5 text-textSecondary" />
                      <span>Duplicate Page</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setContextMenuId(null);
                        onExportPdfPage(node.id, node.title || 'Untitled');
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-textPrimary hover:bg-hover transition"
                    >
                      <FileDown className="w-3.5 h-3.5 text-textSecondary" />
                      <span>Export PDF</span>
                    </button>

                    <div className="my-1 border-t border-borderSubtle" />

                    <button
                      type="button"
                      onClick={() => {
                        setContextMenuId(null);
                        onTrashPage(node.id);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Move to Trash</span>
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                title="Create nested sub-page"
                onClick={(e) => {
                  e.stopPropagation();
                  setExpandedIds((prev) => ({ ...prev, [node.id]: true }));
                  onCreatePage(node.id);
                }}
                className="p-1 rounded hover:bg-borderSubtle/70 text-textMuted hover:text-textPrimary"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Recursive Children */}
        {isExpanded && hasChildren && (
          <div className="mt-0.5">
            {children.map((child) => renderTreeItem(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  if (collapsed) return null;

  const rootNodes = childrenByParent.get(null) ?? [];
  const filteredTrash = trashedNodes.filter(
    (t) =>
      !trashFilter.trim() ||
      (t.title || 'Untitled')
        .toLowerCase()
        .includes(trashFilter.trim().toLowerCase())
  );

  return (
    <aside className="no-print relative w-64 shrink-0 h-screen sticky top-0 bg-sidebar border-r border-borderSubtle flex flex-col select-none z-30">
      {/* Workspace Header */}
      <div className="h-11 px-3 flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-5 h-5 rounded bg-hover border border-borderSubtle flex items-center justify-center text-textSecondary text-[11px] font-medium shrink-0">
            M
          </div>
          <span className="text-sm font-medium text-textPrimary truncate">
            My Workspace
          </span>
        </div>

        <button
          type="button"
          onClick={onCollapse}
          title="Collapse sidebar (Ctrl+\)"
          className="p-1 rounded text-textMuted hover:text-textPrimary hover:bg-hover transition"
        >
          <PanelLeftClose className="w-4 h-4" />
        </button>
      </div>

      {/* Search & New Page Controls */}
      <div className="px-2 pb-2 space-y-0.5">
        <button
          type="button"
          onClick={onOpenSearch}
          className="w-full flex items-center justify-between px-2 py-1.5 rounded-md hover:bg-hover text-xs text-textSecondary hover:text-textPrimary transition"
        >
          <span className="inline-flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-textMuted" />
            <span>Search</span>
          </span>
          <kbd className="text-[10px] text-textMuted font-sans">Ctrl+K</kbd>
        </button>

        <button
          type="button"
          onClick={() => onCreatePage(null)}
          className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-hover text-xs text-textSecondary hover:text-textPrimary transition"
        >
          <Plus className="w-3.5 h-3.5 text-textMuted" />
          <span>New page</span>
        </button>
      </div>

      {/* Nested Tree Scroll Area */}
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
        className="flex-1 overflow-y-auto px-2 py-1 space-y-0.5"
      >
        <div className="px-2 py-1 text-[11px] font-medium text-textMuted flex items-center justify-between">
          <span>Private</span>
          <button
            type="button"
            title="New page"
            onClick={() => onCreatePage(null)}
            className="p-0.5 rounded hover:bg-hover text-textMuted hover:text-textPrimary transition"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {rootNodes.map((node) => renderTreeItem(node, 0))}

        {rootNodes.length === 0 && (
          <button
            type="button"
            onClick={() => onCreatePage(null)}
            className="w-full px-2 py-1.5 rounded-md text-left text-xs text-textMuted hover:text-textSecondary hover:bg-hover transition"
          >
            + New page
          </button>
        )}
      </div>

      {/* Footer: Trash & Backup */}
      <div className="p-2 border-t border-borderSubtle space-y-0.5 relative">
        <button
          type="button"
          onClick={() => setTrashOpen((prev) => !prev)}
          className={`w-full flex items-center justify-between px-2 py-1.5 rounded-md text-xs transition ${
            trashOpen
              ? 'bg-hover text-textPrimary font-medium'
              : 'text-textSecondary hover:bg-hover hover:text-textPrimary'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <Trash2 className="w-3.5 h-3.5 text-textMuted" />
            <span>Trash</span>
          </span>
          {trashedNodes.length > 0 && (
            <span className="text-[11px] text-textMuted">
              {trashedNodes.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onDownloadBackup}
          title="Export workspace backup"
          className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs text-textSecondary hover:bg-hover hover:text-textPrimary transition"
        >
          <Archive className="w-3.5 h-3.5 text-textMuted" />
          <span>Export backup</span>
        </button>

        {/* Dedicated Trash Drawer Popover */}
        {trashOpen && (
          <div
            ref={trashDrawerRef}
            className="absolute left-full bottom-2 ml-2 z-50 w-80 rounded-2xl bg-elevated border border-borderStrong shadow-2xl p-3 text-textPrimary"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold flex items-center gap-1.5">
                <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                Trash ({trashedNodes.length})
              </span>
              {trashedNodes.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (!confirmEmptyTrash) {
                      setConfirmEmptyTrash(true);
                    } else {
                      setConfirmEmptyTrash(false);
                      onEmptyTrash();
                    }
                  }}
                  className="text-[11px] text-rose-400 hover:underline font-medium"
                >
                  {confirmEmptyTrash ? 'Click again to Empty' : 'Empty Trash'}
                </button>
              )}
            </div>

            <input
              type="text"
              value={trashFilter}
              onChange={(e) => setTrashFilter(e.target.value)}
              placeholder="Filter trashed pages..."
              className="w-full px-2.5 py-1.5 mb-2 rounded-lg bg-canvas border border-borderSubtle text-xs text-textPrimary placeholder:text-textMuted focus:outline-none focus:border-accent"
            />

            <div className="max-h-60 overflow-y-auto space-y-1">
              {filteredTrash.length === 0 ? (
                <div className="py-8 text-center text-xs text-textMuted">
                  Trash is empty
                </div>
              ) : (
                filteredTrash.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg hover:bg-hover text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <PageIconView icon={t.icon} size="sm" />
                      <span className="truncate">{t.title || 'Untitled'}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        title="Restore Page"
                        onClick={() => onRestorePage(t.id)}
                        className="p-1 rounded hover:bg-emerald-500/15 text-emerald-400"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Permanently Delete"
                        onClick={() => {
                          if (confirmDeleteId === t.id) {
                            setConfirmDeleteId(null);
                            onPermanentDeletePage(t.id);
                          } else {
                            setConfirmDeleteId(t.id);
                          }
                        }}
                        className={`px-1.5 py-1 rounded text-[10px] font-medium transition ${
                          confirmDeleteId === t.id
                            ? 'bg-rose-500 text-white'
                            : 'hover:bg-rose-500/15 text-rose-400'
                        }`}
                      >
                        {confirmDeleteId === t.id ? 'Confirm' : 'Delete'}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
