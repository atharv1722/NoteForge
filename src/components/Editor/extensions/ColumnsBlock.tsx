import React, { useRef, useState } from 'react';
import { mergeAttributes, Node } from '@tiptap/core';
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import { Columns, Plus, Trash2 } from 'lucide-react';
import { useWorkspaceContext } from '../../../context/WorkspaceContext';

function normalizeWidths(count: number, raw?: unknown): number[] {
  if (
    Array.isArray(raw) &&
    raw.length === count &&
    raw.every((n) => typeof n === 'number' && Number.isFinite(n) && n > 0)
  ) {
    const sum = raw.reduce((a, b) => a + b, 0);
    if (sum > 0) {
      return raw.map((n) => Number(((n / sum) * 100).toFixed(2)));
    }
  }
  const equal = Number((100 / Math.max(1, count)).toFixed(2));
  return Array.from({ length: Math.max(1, count) }, () => equal);
}

export const ColumnItem = Node.create({
  name: 'columnItem',
  content: 'block+',
  defining: true,
  isolating: true,

  addAttributes() {
    return {
      width: {
        default: null,
        parseHTML: (el) => {
          const w = el.getAttribute('data-col-width');
          return w ? Number(w) : null;
        },
        renderHTML: (attrs) =>
          attrs.width ? { 'data-col-width': String(attrs.width) } : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-column-item]' }];
  },

  renderHTML({ HTMLAttributes }) {
    const widthVal = HTMLAttributes['data-col-width'];
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-column-item': 'true',
        class: 'noteforge-column-item',
        style: widthVal ? `flex: 0 0 ${widthVal}%; width: ${widthVal}%;` : 'flex: 1 1 0%;',
      }),
      0,
    ];
  },
});

const ColumnListView: React.FC<NodeViewProps> = ({
  node,
  getPos,
  editor,
  deleteNode,
}) => {
  const { isPrintMode } = useWorkspaceContext();
  const containerRef = useRef<HTMLDivElement>(null);
  const [draggingDivider, setDraggingDivider] = useState<number | null>(null);

  const colCount = Math.max(1, node.childCount);
  const currentWidths = normalizeWidths(
    colCount,
    Array.from({ length: colCount }, (_, i) => node.child(i).attrs.width)
  );

  const applyWidths = (nextWidths: number[]) => {
    const pos = typeof getPos === 'function' ? getPos() : null;
    if (pos === null || pos === undefined) return;
    const { state, view } = editor;
    const listNode = state.doc.nodeAt(pos);
    if (!listNode) return;

    const tr = state.tr;
    let offset = pos + 1;
    for (let i = 0; i < listNode.childCount; i++) {
      const child = listNode.child(i);
      const w = nextWidths[i] ?? Number((100 / listNode.childCount).toFixed(2));
      tr.setNodeMarkup(offset, undefined, { ...child.attrs, width: w });
      offset += child.nodeSize;
    }
    if (tr.docChanged) {
      view.dispatch(tr);
    }
  };

  const handleStartResize = (dividerIndex: number, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const container = containerRef.current;
    if (!container) return;

    const totalWidth = container.getBoundingClientRect().width || 680;
    const startX = e.clientX;
    const startWidths = [...currentWidths];
    const leftStart = startWidths[dividerIndex];
    const rightStart = startWidths[dividerIndex + 1];
    const pairTotal = leftStart + rightStart;
    const minPct = 15;

    setDraggingDivider(dividerIndex);

    const onMove = (ev: MouseEvent) => {
      const deltaPct = ((ev.clientX - startX) / totalWidth) * 100;
      const nextLeft = Math.max(
        minPct,
        Math.min(pairTotal - minPct, leftStart + deltaPct)
      );
      const nextRight = pairTotal - nextLeft;
      const next = [...startWidths];
      next[dividerIndex] = Number(nextLeft.toFixed(2));
      next[dividerIndex + 1] = Number(nextRight.toFixed(2));
      applyWidths(next);
    };

    const onUp = () => {
      setDraggingDivider(null);
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };

    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  };

  const handleAddColumn = () => {
    if (colCount >= 4) return;
    const pos = typeof getPos === 'function' ? getPos() : null;
    if (pos === null || pos === undefined) return;
    const { state, view } = editor;
    const listNode = state.doc.nodeAt(pos);
    if (!listNode) return;

    const nextCount = listNode.childCount + 1;
    const equal = Number((100 / nextCount).toFixed(2));
    const newCol = state.schema.nodes.columnItem.create(
      { width: equal },
      state.schema.nodes.paragraph.create()
    );

    const tr = state.tr;
    let offset = pos + 1;
    for (let i = 0; i < listNode.childCount; i++) {
      const child = listNode.child(i);
      tr.setNodeMarkup(offset, undefined, { ...child.attrs, width: equal });
      offset += child.nodeSize;
    }
    tr.insert(pos + listNode.nodeSize - 1, newCol);
    view.dispatch(tr);
  };

  // Compute cumulative left offsets for divider handles
  const dividerOffsets: number[] = [];
  let acc = 0;
  for (let i = 0; i < colCount - 1; i++) {
    acc += currentWidths[i];
    dividerOffsets.push(acc);
  }

  return (
    <NodeViewWrapper
      data-column-list="true"
      className="noteforge-column-list group/cols relative my-3"
    >
      {!isPrintMode && editor.isEditable && (
        <div
          contentEditable={false}
          className="no-print opacity-0 group-hover/cols:opacity-100 transition-opacity absolute -top-6 right-0 z-20 flex items-center gap-1 px-1.5 py-0.5 rounded-md notion-popover text-[11px] text-textSecondary select-none"
        >
          <Columns className="w-3 h-3 text-textMuted" />
          <span>{colCount} cols</span>
          {colCount < 4 && (
            <button
              type="button"
              onClick={handleAddColumn}
              title="Add column"
              className="p-0.5 rounded hover:bg-hover hover:text-textPrimary transition"
            >
              <Plus className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              applyWidths(
                Array.from({ length: colCount }, () =>
                  Number((100 / colCount).toFixed(2))
                )
              )
            }
            title="Equalize column widths"
            className="px-1 rounded hover:bg-hover hover:text-textPrimary transition"
          >
            Equal
          </button>
          <button
            type="button"
            onClick={() => deleteNode()}
            title="Delete columns block"
            className="p-0.5 rounded text-[var(--notion-text-red)] hover:bg-hover transition"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      )}

      <div ref={containerRef} className="relative">
        <NodeViewContent className="noteforge-columns-row" />

        {/* Resizable column dividers */}
        {!isPrintMode &&
          editor.isEditable &&
          dividerOffsets.map((pct, idx) => (
            <div
              key={idx}
              contentEditable={false}
              onMouseDown={(e) => handleStartResize(idx, e)}
              title="Drag to resize columns"
              style={{ left: `calc(${pct}% - 4px)` }}
              className={`no-print absolute top-0 bottom-0 w-2 cursor-col-resize z-10 flex items-center justify-center group/div ${
                draggingDivider === idx ? 'opacity-100' : 'opacity-0 group-hover/cols:opacity-100'
              } transition-opacity`}
            >
              <div
                className={`w-[2px] h-full rounded-full transition-colors ${
                  draggingDivider === idx
                    ? 'bg-accent'
                    : 'bg-borderSubtle group-hover/div:bg-accent'
                }`}
              />
            </div>
          ))}
      </div>
    </NodeViewWrapper>
  );
};

export const ColumnList = Node.create({
  name: 'columnList',
  group: 'block',
  content: 'columnItem+',
  defining: true,

  parseHTML() {
    return [{ tag: 'div[data-column-list]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-column-list': 'true' }),
      0,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ColumnListView);
  },
});

export function createColumnsContent(count: 2 | 3 | 4) {
  const width = Number((100 / count).toFixed(2));
  return {
    type: 'columnList',
    content: Array.from({ length: count }, () => ({
      type: 'columnItem',
      attrs: { width },
      content: [{ type: 'paragraph' }],
    })),
  };
}
