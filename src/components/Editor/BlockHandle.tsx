import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Editor } from '@tiptap/react';
import { TextSelection } from '@tiptap/pm/state';
import {
  ArrowRightLeft,
  ChevronRight,
  Copy,
  GripVertical,
  Palette,
  Plus,
  Trash2,
} from 'lucide-react';
import type { NotionColorId } from '../../../shared/types';
import { NOTION_COLOR_TOKENS } from '../../theme/themeEngine';
import { TURN_INTO_OPTIONS, turnBlockInto } from './blockTransforms';

interface BlockInfo {
  index: number;
  pos: number;
  nodeSize: number;
  top: number;
}

export const BlockHandle: React.FC<{
  editor: Editor;
  containerRef: React.RefObject<HTMLDivElement | null>;
  onOpenSlashAtCoords: (coords: { top: number; left: number }) => void;
}> = ({ editor, containerRef, onOpenSlashAtCoords }) => {
  const [hoveredBlock, setHoveredBlock] = useState<BlockInfo | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(
    null
  );
  const [activeSub, setActiveSub] = useState<'none' | 'turnInto' | 'color'>(
    'none'
  );
  const [draggingBlock, setDraggingBlock] = useState<BlockInfo | null>(null);
  const [dropLineTop, setDropLineTop] = useState<number | null>(null);

  const dropTargetIndexRef = useRef<number | null>(null);
  const handleHoveringRef = useRef<boolean>(false);
  const gutterOverrideRef = useRef<boolean>(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const closeMenu = useCallback(() => {
    setMenuOpen(false);
    setActiveSub('none');
    setMenuPos(null);
  }, []);

  const computeTopLevelBlocks = useCallback((): Array<
    BlockInfo & { bottom: number; dom: HTMLElement }
  > => {
    const container = containerRef.current;
    if (!container || !editor.view) return [];
    const containerRect = container.getBoundingClientRect();
    const list: Array<BlockInfo & { bottom: number; dom: HTMLElement }> = [];

    let offset = 0;
    const doc = editor.state.doc;
    for (let i = 0; i < doc.childCount; i++) {
      const child = doc.child(i);
      const pos = offset;
      offset += child.nodeSize;

      const domNode = editor.view.nodeDOM(pos);
      if (domNode instanceof HTMLElement) {
        const rect = domNode.getBoundingClientRect();
        list.push({
          index: i,
          pos,
          nodeSize: child.nodeSize,
          top: rect.top - containerRect.top,
          bottom: rect.bottom - containerRect.top,
          dom: domNode,
        });
      }
    }
    return list;
  }, [containerRef, editor]);

  const getFocusedTopLevelBlock = useCallback((): BlockInfo | null => {
    const blocks = computeTopLevelBlocks();
    if (blocks.length === 0) return null;
    const selPos = editor.state.selection.from;
    const found =
      blocks.find((b) => selPos >= b.pos && selPos < b.pos + b.nodeSize) ??
      blocks[blocks.length - 1];
    if (!found) return null;
    return {
      index: found.index,
      pos: found.pos,
      nodeSize: found.nodeSize,
      top: found.top,
    };
  }, [computeTopLevelBlocks, editor]);

  // Keep '+' and '⋮⋮' synced to the currently focused block (keyboard cursor) by default
  useEffect(() => {
    const syncToSelection = () => {
      if (menuOpen || draggingBlock || handleHoveringRef.current || gutterOverrideRef.current) {
        return;
      }
      const focused = getFocusedTopLevelBlock();
      if (focused) {
        setHoveredBlock(focused);
      }
    };

    syncToSelection();
    editor.on('selectionUpdate', syncToSelection);
    editor.on('update', syncToSelection);
    editor.on('focus', syncToSelection);
    window.addEventListener('resize', syncToSelection);
    return () => {
      editor.off('selectionUpdate', syncToSelection);
      editor.off('update', syncToSelection);
      editor.off('focus', syncToSelection);
      window.removeEventListener('resize', syncToSelection);
    };
  }, [editor, getFocusedTopLevelBlock, menuOpen, draggingBlock]);

  // Only shift to another block when the mouse actively hovers over the left gutter / handle area
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (menuOpen || draggingBlock || handleHoveringRef.current) return;
      const rect = container.getBoundingClientRect();
      const inLeftGutter =
        e.clientX >= rect.left - 72 &&
        e.clientX <= rect.left + 12 &&
        e.clientY >= rect.top - 8 &&
        e.clientY <= rect.bottom + 8;

      if (!inLeftGutter) {
        if (gutterOverrideRef.current) {
          gutterOverrideRef.current = false;
          const focused = getFocusedTopLevelBlock();
          if (focused) setHoveredBlock(focused);
        }
        return;
      }

      gutterOverrideRef.current = true;
      const relY = e.clientY - rect.top;
      const blocks = computeTopLevelBlocks();
      const found = blocks.find(
        (b) => relY >= b.top - 6 && relY <= b.bottom + 6
      );
      if (found) {
        setHoveredBlock({
          index: found.index,
          pos: found.pos,
          nodeSize: found.nodeSize,
          top: found.top,
        });
      }
    };

    const handleMouseLeave = () => {
      if (menuOpen || draggingBlock || handleHoveringRef.current) return;
      gutterOverrideRef.current = false;
      const focused = getFocusedTopLevelBlock();
      setHoveredBlock(focused);
    };

    window.addEventListener('mousemove', handleMouseMove);
    container.addEventListener('mouseleave', handleMouseLeave);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      container.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, [
    containerRef,
    computeTopLevelBlocks,
    getFocusedTopLevelBlock,
    menuOpen,
    draggingBlock,
  ]);

  useEffect(() => {
    if (!menuOpen) return;
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        !(triggerRef.current && triggerRef.current.contains(target))
      ) {
        closeMenu();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMenu();
    };
    const onScrollOrResize = () => closeMenu();

    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [menuOpen, closeMenu]);

  const handlePlusClick = () => {
    if (!hoveredBlock || !containerRef.current) return;
    const { state, view } = editor;
    const targetNode = state.doc.nodeAt(hoveredBlock.pos);
    if (!targetNode) return;

    let cursorTargetPos = hoveredBlock.pos + 1;
    if (
      !(
        targetNode.type.name === 'paragraph' &&
        targetNode.content.size === 0
      )
    ) {
      const insertPos = hoveredBlock.pos + hoveredBlock.nodeSize;
      const pNode = state.schema.nodes.paragraph.create();
      const tr = state.tr.insert(insertPos, pNode);
      tr.setSelection(TextSelection.create(tr.doc, insertPos + 1));
      view.dispatch(tr);
      cursorTargetPos = insertPos + 1;
    } else {
      const tr = state.tr.setSelection(
        TextSelection.create(state.doc, cursorTargetPos)
      );
      view.dispatch(tr);
    }

    view.focus();
    const coords = view.coordsAtPos(cursorTargetPos);
    onOpenSlashAtCoords({ top: coords.bottom, left: coords.left });
  };

  const handleDuplicateBlock = () => {
    if (!hoveredBlock) return;
    const { state, view } = editor;
    const targetNode = state.doc.nodeAt(hoveredBlock.pos);
    if (!targetNode) return;

    const clone = targetNode.type.create(
      { ...targetNode.attrs },
      targetNode.content,
      targetNode.marks
    );
    const insertPos = hoveredBlock.pos + targetNode.nodeSize;
    view.dispatch(state.tr.insert(insertPos, clone));
    closeMenu();
  };

  const handleDeleteBlock = () => {
    if (!hoveredBlock) return;
    const { state, view } = editor;
    const targetNode = state.doc.nodeAt(hoveredBlock.pos);
    if (!targetNode) return;

    if (state.doc.childCount <= 1) {
      const tr = state.tr.replaceWith(
        0,
        state.doc.content.size,
        state.schema.nodes.paragraph.create()
      );
      view.dispatch(tr);
    } else {
      const tr = state.tr.delete(
        hoveredBlock.pos,
        hoveredBlock.pos + targetNode.nodeSize
      );
      view.dispatch(tr);
    }
    closeMenu();
    setHoveredBlock(null);
  };

  const handleApplyBlockColor = (
    kind: 'text' | 'background',
    colorId: NotionColorId
  ) => {
    if (!hoveredBlock) return;
    const { state, view } = editor;
    const targetNode = state.doc.nodeAt(hoveredBlock.pos);
    if (!targetNode) return;

    if (targetNode.type.name === 'calloutBlock' && kind === 'background') {
      const tr = state.tr.setNodeMarkup(hoveredBlock.pos, undefined, {
        ...targetNode.attrs,
        variant: colorId,
      });
      view.dispatch(tr);
      closeMenu();
      return;
    }

    const attrKey = kind === 'text' ? 'textColor' : 'backgroundColor';
    if (attrKey in targetNode.type.spec.attrs! || targetNode.attrs) {
      const tr = state.tr.setNodeMarkup(hoveredBlock.pos, undefined, {
        ...targetNode.attrs,
        [attrKey]: colorId === 'default' ? null : colorId,
      });
      view.dispatch(tr);
    }
    closeMenu();
  };

  const startBlockDrag = (e: React.MouseEvent) => {
    if (!hoveredBlock || !containerRef.current) return;
    const startY = e.clientY;
    const originBlock = hoveredBlock;
    let movedEnough = false;
    let activeColumnEl: HTMLElement | null = null;

    const clearColumnHighlight = () => {
      if (activeColumnEl) {
        activeColumnEl.classList.remove('noteforge-col-drop-active');
        activeColumnEl = null;
      }
    };

    const onMouseMove = (ev: MouseEvent) => {
      if (Math.abs(ev.clientY - startY) > 5) {
        movedEnough = true;
      }
      if (!movedEnough || !containerRef.current) return;

      setDraggingBlock(originBlock);
      closeMenu();

      // Check if cursor is hovering over a columnItem drop zone (not inside the block being dragged)
      const hitEl = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null;
      const colEl = hitEl?.closest<HTMLElement>('[data-column-item="true"]') ?? null;
      const sourceDom = editor.view.nodeDOM(originBlock.pos);
      if (
        colEl &&
        !(sourceDom instanceof HTMLElement && sourceDom.contains(colEl))
      ) {
        if (activeColumnEl !== colEl) {
          clearColumnHighlight();
          activeColumnEl = colEl;
          activeColumnEl.classList.add('noteforge-col-drop-active');
        }
        dropTargetIndexRef.current = null;
        setDropLineTop(null);
        return;
      }

      clearColumnHighlight();

      const containerRect = containerRef.current.getBoundingClientRect();
      const relY = ev.clientY - containerRect.top;
      const blocks = computeTopLevelBlocks();
      if (blocks.length === 0) return;

      let chosenIndex = blocks.length;
      let lineY = blocks[blocks.length - 1].bottom;

      for (let i = 0; i < blocks.length; i++) {
        const mid = (blocks[i].top + blocks[i].bottom) / 2;
        if (relY < mid) {
          chosenIndex = i;
          lineY = blocks[i].top;
          break;
        }
      }

      dropTargetIndexRef.current = chosenIndex;
      setDropLineTop(lineY);
    };

    const onMouseUp = () => {
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);

      const dropCol = activeColumnEl;
      clearColumnHighlight();

      if (!movedEnough) {
        if (menuOpen) {
          closeMenu();
        } else if (triggerRef.current) {
          const rect = triggerRef.current.getBoundingClientRect();
          const menuWidth = 200;
          const menuHeight = 180;
          const left = Math.max(
            12,
            Math.min(rect.left, window.innerWidth - menuWidth - 12)
          );
          const top =
            window.innerHeight - rect.bottom < menuHeight
              ? Math.max(12, rect.top - menuHeight - 4)
              : rect.bottom + 4;
          setMenuPos({ top, left });
          setActiveSub('none');
          setMenuOpen(true);
        }
        return;
      }

      const targetIndex = dropTargetIndexRef.current;
      setDraggingBlock(null);
      setDropLineTop(null);
      dropTargetIndexRef.current = null;

      // Handle drop into a columnItem
      if (dropCol) {
        const { state, view } = editor;
        const blocks = computeTopLevelBlocks();
        const sourceMeta = blocks[originBlock.index];
        if (!sourceMeta) return;
        const movingNode = state.doc.nodeAt(sourceMeta.pos);
        if (!movingNode || movingNode.type.name === 'columnList') return;

        try {
          const colPos = view.posAtDOM(dropCol, 0);
          const $col = state.doc.resolve(colPos);
          let colDepth = -1;
          for (let d = $col.depth; d > 0; d--) {
            if ($col.node(d).type.name === 'columnItem') {
              colDepth = d;
              break;
            }
          }
          if (colDepth !== -1) {
            const colNode = $col.node(colDepth);
            const colInsertPos = $col.end(colDepth);
            const isSingleEmptyP =
              colNode.childCount === 1 &&
              colNode.firstChild?.type.name === 'paragraph' &&
              colNode.firstChild.content.size === 0;

            const tr = state.tr;
            if (colInsertPos > sourceMeta.pos) {
              if (isSingleEmptyP) {
                tr.replaceWith($col.start(colDepth), colInsertPos, movingNode);
              } else {
                tr.insert(colInsertPos, movingNode);
              }
              tr.delete(sourceMeta.pos, sourceMeta.pos + movingNode.nodeSize);
            } else {
              tr.delete(sourceMeta.pos, sourceMeta.pos + movingNode.nodeSize);
              const mappedStart = tr.mapping.map($col.start(colDepth));
              const mappedEnd = tr.mapping.map(colInsertPos);
              if (isSingleEmptyP) {
                tr.replaceWith(mappedStart, mappedEnd, movingNode);
              } else {
                tr.insert(mappedEnd, movingNode);
              }
            }
            view.dispatch(tr);
            return;
          }
        } catch {
          // Fallback if DOM mapping failed
        }
        return;
      }

      if (
        targetIndex === null ||
        targetIndex === originBlock.index ||
        targetIndex === originBlock.index + 1
      ) {
        return;
      }

      const { state, view } = editor;
      const blocks = computeTopLevelBlocks();
      const sourceMeta = blocks[originBlock.index];
      if (!sourceMeta) return;

      const movingNode = state.doc.nodeAt(sourceMeta.pos);
      if (!movingNode) return;

      let destPos = state.doc.content.size;
      if (targetIndex < blocks.length) {
        destPos = blocks[targetIndex].pos;
      }

      const tr = state.tr;
      if (destPos > sourceMeta.pos) {
        tr.insert(destPos, movingNode);
        tr.delete(sourceMeta.pos, sourceMeta.pos + movingNode.nodeSize);
      } else {
        tr.delete(sourceMeta.pos, sourceMeta.pos + movingNode.nodeSize);
        tr.insert(destPos, movingNode);
      }
      view.dispatch(tr);
    };

    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  };

  if (!hoveredBlock) return null;

  const subMenuOpensLeft =
    menuPos !== null && menuPos.left + 200 + 210 > window.innerWidth;

  return (
    <>
      <div
        style={{ top: Math.max(0, hoveredBlock.top + 2) }}
        onMouseEnter={() => {
          handleHoveringRef.current = true;
        }}
        onMouseLeave={() => {
          handleHoveringRef.current = false;
        }}
        className="no-print absolute -left-12 z-20 flex items-center gap-0.5 select-none pr-1"
      >
        <button
          type="button"
          title="Click to add block below"
          onClick={handlePlusClick}
          className="w-5 h-6 rounded-md flex items-center justify-center text-textMuted hover:text-textPrimary hover:bg-hover transition"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>

        <button
          ref={triggerRef}
          type="button"
          title="Drag to move • Click to open menu"
          onMouseDown={startBlockDrag}
          className="w-5 h-6 rounded-md flex items-center justify-center text-textMuted hover:text-textPrimary hover:bg-hover cursor-grab active:cursor-grabbing transition"
        >
          <GripVertical className="w-3.5 h-3.5" />
        </button>
      </div>

      {menuOpen &&
        menuPos &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              top: menuPos.top,
              left: menuPos.left,
              zIndex: 9999,
            }}
            className="no-print w-48 rounded-lg notion-popover p-1 text-xs text-textPrimary select-none"
          >
            <button
              type="button"
              onClick={handleDeleteBlock}
              onMouseEnter={() => setActiveSub('none')}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-[var(--notion-text-red)] hover:bg-hover transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>

            <button
              type="button"
              onClick={handleDuplicateBlock}
              onMouseEnter={() => setActiveSub('none')}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-textPrimary hover:bg-hover transition"
            >
              <Copy className="w-3.5 h-3.5 text-textMuted" />
              <span>Duplicate</span>
            </button>

            <div className="my-1 border-t border-borderSubtle" />

            {/* Turn into trigger */}
            <div className="relative">
              <button
                type="button"
                onMouseEnter={() => setActiveSub('turnInto')}
                onClick={() =>
                  setActiveSub((prev) =>
                    prev === 'turnInto' ? 'none' : 'turnInto'
                  )
                }
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md transition ${
                  activeSub === 'turnInto'
                    ? 'bg-hover text-textPrimary'
                    : 'text-textPrimary hover:bg-hover'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <ArrowRightLeft className="w-3.5 h-3.5 text-textMuted" />
                  <span>Turn into</span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-textMuted" />
              </button>

              {activeSub === 'turnInto' && (
                <div
                  className={`absolute top-0 w-44 max-h-72 overflow-y-auto rounded-lg notion-popover p-1 ${
                    subMenuOpensLeft ? 'right-full mr-1' : 'left-full ml-1'
                  }`}
                >
                  {TURN_INTO_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        turnBlockInto(editor, opt.id, hoveredBlock.pos);
                        closeMenu();
                      }}
                      className="w-full flex items-center justify-between px-2 py-1.5 rounded-md text-left text-textPrimary hover:bg-hover transition"
                    >
                      <span>{opt.label}</span>
                      <span className="text-[10px] text-textMuted font-mono">
                        {opt.shortLabel}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Color trigger */}
            <div className="relative">
              <button
                type="button"
                onMouseEnter={() => setActiveSub('color')}
                onClick={() =>
                  setActiveSub((prev) => (prev === 'color' ? 'none' : 'color'))
                }
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md transition ${
                  activeSub === 'color'
                    ? 'bg-hover text-textPrimary'
                    : 'text-textPrimary hover:bg-hover'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <Palette className="w-3.5 h-3.5 text-textMuted" />
                  <span>Color</span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-textMuted" />
              </button>

              {activeSub === 'color' && (
                <div
                  className={`absolute top-0 w-52 max-h-80 overflow-y-auto rounded-lg notion-popover p-1.5 space-y-2 ${
                    subMenuOpensLeft ? 'right-full mr-1' : 'left-full ml-1'
                  }`}
                >
                  <div>
                    <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-textMuted">
                      Text color
                    </div>
                    <div className="grid grid-cols-2 gap-0.5 mt-0.5">
                      {NOTION_COLOR_TOKENS.map((t) => (
                        <button
                          key={`txt-${t.id}`}
                          type="button"
                          onClick={() => handleApplyBlockColor('text', t.id)}
                          className="flex items-center gap-1.5 px-2 py-1 rounded-md text-left hover:bg-hover transition"
                        >
                          <span
                            className="w-4 h-4 rounded border border-borderSubtle flex items-center justify-center text-[10px] font-semibold shrink-0"
                            style={{ color: t.textVar }}
                          >
                            A
                          </span>
                          <span className="truncate text-[11px]">{t.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-borderSubtle pt-1.5">
                    <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-textMuted">
                      Background
                    </div>
                    <div className="grid grid-cols-2 gap-0.5 mt-0.5">
                      {NOTION_COLOR_TOKENS.map((t) => (
                        <button
                          key={`bg-${t.id}`}
                          type="button"
                          onClick={() =>
                            handleApplyBlockColor('background', t.id)
                          }
                          className="flex items-center gap-1.5 px-2 py-1 rounded-md text-left hover:bg-hover transition"
                        >
                          <span
                            className="w-4 h-4 rounded border border-borderSubtle shrink-0"
                            style={{
                              backgroundColor:
                                t.id === 'default'
                                  ? 'var(--bg-canvas)'
                                  : t.blockBgVar,
                            }}
                          />
                          <span className="truncate text-[11px]">{t.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}

      {dropLineTop !== null && (
        <div
          style={{ top: dropLineTop }}
          className="no-print pointer-events-none absolute left-0 right-0 h-0.5 bg-accent rounded-full z-30"
        />
      )}
    </>
  );
};
