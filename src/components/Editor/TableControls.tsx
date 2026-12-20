import React from 'react';
import type { Editor } from '@tiptap/react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Columns,
  PanelLeft,
  PanelTop,
  Plus,
  Rows,
  Trash2,
} from 'lucide-react';

function setActiveColumnAlignment(
  editor: Editor,
  align: 'left' | 'center' | 'right'
): void {
  const { state, view } = editor;
  const { $from } = state.selection;

  let tableDepth = -1;
  let cellDepth = -1;
  for (let d = $from.depth; d > 0; d--) {
    const name = $from.node(d).type.name;
    if (
      cellDepth === -1 &&
      (name === 'tableCell' || name === 'tableHeader')
    ) {
      cellDepth = d;
    }
    if (name === 'table') {
      tableDepth = d;
      break;
    }
  }

  if (tableDepth === -1 || cellDepth === -1) return;

  const rowDepth = cellDepth - 1;
  const colIndex = $from.index(rowDepth);
  const tableNode = $from.node(tableDepth);
  const tableStart = $from.start(tableDepth);

  const tr = state.tr;
  let rowOffset = 0;
  for (let r = 0; r < tableNode.childCount; r++) {
    const rowNode = tableNode.child(r);
    if (colIndex < rowNode.childCount) {
      let cellOffset = 1; // inside tableRow
      for (let c = 0; c < colIndex; c++) {
        cellOffset += rowNode.child(c).nodeSize;
      }
      const cellNode = rowNode.child(colIndex);
      const cellPos = tableStart + rowOffset + cellOffset;
      tr.setNodeMarkup(cellPos, undefined, {
        ...cellNode.attrs,
        textAlign: align,
      });
    }
    rowOffset += rowNode.nodeSize;
  }

  if (tr.docChanged) {
    view.dispatch(tr);
  }
}

export const TableControls: React.FC<{ editor: Editor }> = ({ editor }) => {
  if (!editor.isActive('table')) return null;

  return (
    <div className="no-print sticky top-2 z-30 mb-2 flex items-center justify-between flex-wrap gap-1.5 px-3 py-1.5 rounded-xl bg-elevated/95 backdrop-blur border border-borderStrong shadow-lg text-xs">
      <div className="flex items-center gap-1 flex-wrap">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-accent mr-1">
          Table
        </span>

        <button
          type="button"
          title="Toggle Header Row"
          onClick={() => editor.chain().focus().toggleHeaderRow().run()}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-hover text-textSecondary hover:text-textPrimary transition"
        >
          <PanelTop className="w-3.5 h-3.5" />
          <span>Header Row</span>
        </button>

        <button
          type="button"
          title="Toggle Header Column"
          onClick={() => editor.chain().focus().toggleHeaderColumn().run()}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-hover text-textSecondary hover:text-textPrimary transition"
        >
          <PanelLeft className="w-3.5 h-3.5" />
          <span>Header Col</span>
        </button>

        <span className="w-px h-3.5 bg-borderSubtle mx-0.5" />

        <button
          type="button"
          title="Add Row Above"
          onClick={() => editor.chain().focus().addRowBefore().run()}
          className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md hover:bg-hover text-textSecondary hover:text-textPrimary transition"
        >
          <Plus className="w-3 h-3" />
          <span>Row ↑</span>
        </button>
        <button
          type="button"
          title="Add Row Below"
          onClick={() => editor.chain().focus().addRowAfter().run()}
          className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md hover:bg-hover text-textSecondary hover:text-textPrimary transition"
        >
          <Rows className="w-3 h-3" />
          <span>+Row ↓</span>
        </button>
        <button
          type="button"
          title="Delete Current Row"
          onClick={() => editor.chain().focus().deleteRow().run()}
          className="px-2 py-1 rounded-md hover:bg-rose-500/15 text-textSecondary hover:text-rose-400 transition"
        >
          -Row
        </button>

        <span className="w-px h-3.5 bg-borderSubtle mx-0.5" />

        <button
          type="button"
          title="Add Column Left"
          onClick={() => editor.chain().focus().addColumnBefore().run()}
          className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md hover:bg-hover text-textSecondary hover:text-textPrimary transition"
        >
          <Plus className="w-3 h-3" />
          <span>Col ←</span>
        </button>
        <button
          type="button"
          title="Add Column Right"
          onClick={() => editor.chain().focus().addColumnAfter().run()}
          className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md hover:bg-hover text-textSecondary hover:text-textPrimary transition"
        >
          <Columns className="w-3 h-3" />
          <span>+Col →</span>
        </button>
        <button
          type="button"
          title="Delete Current Column"
          onClick={() => editor.chain().focus().deleteColumn().run()}
          className="px-2 py-1 rounded-md hover:bg-rose-500/15 text-textSecondary hover:text-rose-400 transition"
        >
          -Col
        </button>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          title="Align Column Left"
          onClick={() => setActiveColumnAlignment(editor, 'left')}
          className="p-1.5 rounded-md hover:bg-hover text-textSecondary hover:text-textPrimary transition"
        >
          <AlignLeft className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title="Align Column Center"
          onClick={() => setActiveColumnAlignment(editor, 'center')}
          className="p-1.5 rounded-md hover:bg-hover text-textSecondary hover:text-textPrimary transition"
        >
          <AlignCenter className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title="Align Column Right"
          onClick={() => setActiveColumnAlignment(editor, 'right')}
          className="p-1.5 rounded-md hover:bg-hover text-textSecondary hover:text-textPrimary transition"
        >
          <AlignRight className="w-3.5 h-3.5" />
        </button>

        <span className="w-px h-3.5 bg-borderSubtle mx-0.5" />

        <button
          type="button"
          title="Delete Entire Table"
          onClick={() => editor.chain().focus().deleteTable().run()}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-rose-400 hover:bg-rose-500/15 transition"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Delete</span>
        </button>
      </div>
    </div>
  );
};
