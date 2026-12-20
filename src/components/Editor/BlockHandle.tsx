import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { TextSelection } from '@tiptap/pm/state';
import { Copy, GripVertical, Plus, Trash2 } from 'lucide-react';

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
  const [draggingBlock, setDraggingBlock] = useState<BlockInfo | null>(null);
  const [dropLineTop, setDropLineTop] = useState<number | null>(null);
  const dropTargetIndexRef = useRef<number | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (menuOpen || draggingBlock) return;
      const rect = container.getBoundingClientRect();
      const relY = e.clientY - rect.top;
      const blocks = computeTopLevelBlocks();
      const found = blocks.find(
        (b) => relY >= b.top - 4 && relY <= b.bottom + 4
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
      if (!menuOpen && !draggingBlock) {
        setHoveredBlock(null);
      }
    };

    container.addEventListener('mousemove', handleMouseMove);
    container.addEventListener('mouseleave', handleMouseLeave);
    return () => {
      container.removeEventListener('mousemove', handleMouseMove);
      container.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, [containerRef, computeTopLevelBlocks, menuOpen, draggingBlock]);

  useEffect(() => {
    if (!menuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [menuOpen]);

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
    setMenuOpen(false);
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
    setMenuOpen(false);
    setHoveredBlock(null);
  };

  const startBlockDrag = (e: React.MouseEvent) => {
    if (!hoveredBlock || !containerRef.current) return;
    const startY = e.clientY;
    const originBlock = hoveredBlock;
    let movedEnough = false;

    const onMouseMove = (ev: MouseEvent) => {
      if (Math.abs(ev.clientY - startY) > 5) {
        movedEnough = true;
      }
      if (!movedEnough || !containerRef.current) return;

      setDraggingBlock(originBlock);
      setMenuOpen(false);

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

      if (!movedEnough) {
        // Treat simple click on ⋮⋮ handle as opening block options menu
        setMenuOpen((prev) => !prev);
        return;
      }

      const targetIndex = dropTargetIndexRef.current;
      setDraggingBlock(null);
      setDropLineTop(null);
      dropTargetIndexRef.current = null;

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

  return (
    <>
      <div
        style={{ top: Math.max(0, hoveredBlock.top + 2) }}
        className="no-print absolute -left-12 z-20 flex items-center gap-0.5 select-none"
      >
        <button
          type="button"
          title="Add block below (+)"
          onClick={handlePlusClick}
          className="w-5 h-6 rounded-md flex items-center justify-center text-textMuted hover:text-textPrimary hover:bg-hover transition"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            title="Drag to reorder block • Click for Duplicate / Delete"
            onMouseDown={startBlockDrag}
            className="w-5 h-6 rounded-md flex items-center justify-center text-textMuted hover:text-textPrimary hover:bg-hover cursor-grab active:cursor-grabbing transition"
          >
            <GripVertical className="w-3.5 h-3.5" />
          </button>

          {menuOpen && (
            <div className="absolute left-0 top-full mt-1 z-50 w-44 rounded-xl bg-elevated border border-borderStrong shadow-2xl p-1 text-xs">
              <button
                type="button"
                onClick={handleDuplicateBlock}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-textPrimary hover:bg-hover transition"
              >
                <Copy className="w-3.5 h-3.5 text-textSecondary" />
                <span>Duplicate block</span>
              </button>
              <button
                type="button"
                onClick={handleDeleteBlock}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete block</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {dropLineTop !== null && (
        <div
          style={{ top: dropLineTop }}
          className="no-print pointer-events-none absolute left-0 right-0 h-0.5 bg-accent rounded-full shadow-[0_0_8px_rgba(59,130,246,0.8)] z-30"
        />
      )}
    </>
  );
};
