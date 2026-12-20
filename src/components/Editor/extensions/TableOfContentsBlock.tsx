import React, { useEffect, useState } from 'react';
import { mergeAttributes, Node } from '@tiptap/core';
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import { ListTree, Trash2 } from 'lucide-react';
import { useWorkspaceContext } from '../../../context/WorkspaceContext';

interface TocHeadingItem {
  pos: number;
  level: 1 | 2 | 3;
  text: string;
}

const TableOfContentsView: React.FC<NodeViewProps> = ({
  editor,
  deleteNode,
}) => {
  const { isPrintMode } = useWorkspaceContext();
  const [headings, setHeadings] = useState<TocHeadingItem[]>([]);

  useEffect(() => {
    const collect = () => {
      const items: TocHeadingItem[] = [];
      editor.state.doc.descendants((node, pos) => {
        if (node.type.name === 'heading') {
          const level = Math.min(3, Math.max(1, Number(node.attrs.level || 1))) as
            | 1
            | 2
            | 3;
          const text = node.textContent.trim();
          if (text) {
            items.push({ pos, level, text });
          }
          return false;
        }
        if (node.type.name === 'toggleBlock') {
          const lvl = Number(node.attrs.level || 0);
          if (lvl >= 1 && lvl <= 3 && node.firstChild) {
            const text = node.firstChild.textContent.trim();
            if (text) {
              items.push({ pos, level: lvl as 1 | 2 | 3, text });
            }
          }
        }
        return true;
      });
      setHeadings(items);
    };

    collect();
    editor.on('update', collect);
    return () => {
      editor.off('update', collect);
    };
  }, [editor]);

  const jumpToHeading = (pos: number) => {
    if (isPrintMode) return;
    try {
      const domNode = editor.view.nodeDOM(pos);
      if (domNode instanceof HTMLElement) {
        domNode.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      const targetPos = Math.min(pos + 1, editor.state.doc.content.size);
      editor.chain().focus().setTextSelection(targetPos).run();
    } catch {
      // Ignore stale position
    }
  };

  return (
    <NodeViewWrapper
      data-table-of-contents="true"
      className="noteforge-toc-block noteforge-avoid-break group/toc relative my-3 rounded-lg border border-borderSubtle bg-elevated/40 px-4 py-3 select-none"
    >
      <div
        contentEditable={false}
        className="flex items-center justify-between mb-1.5"
      >
        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-textMuted">
          <ListTree className="w-3.5 h-3.5" />
          <span>Table of Contents</span>
        </div>

        {!isPrintMode && editor.isEditable && (
          <button
            type="button"
            onClick={() => deleteNode()}
            title="Remove Table of Contents"
            className="no-print opacity-0 group-hover/toc:opacity-100 p-1 rounded text-textMuted hover:text-[var(--notion-text-red)] hover:bg-hover transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {headings.length === 0 ? (
        <div
          contentEditable={false}
          className="text-xs text-textMuted italic py-1"
        >
          Add headings (H1, H2, H3) to generate a table of contents.
        </div>
      ) : (
        <nav contentEditable={false} className="space-y-0.5">
          {headings.map((h, idx) => (
            <button
              key={`${h.pos}-${idx}`}
              type="button"
              onClick={() => jumpToHeading(h.pos)}
              style={{ paddingLeft: `${(h.level - 1) * 14}px` }}
              className="w-full text-left py-1 px-1.5 rounded text-xs text-textSecondary hover:text-textPrimary hover:bg-hover transition truncate block underline decoration-borderStrong/60 underline-offset-2"
            >
              {h.text}
            </button>
          ))}
        </nav>
      )}
    </NodeViewWrapper>
  );
};

export const TableOfContentsBlock = Node.create({
  name: 'tableOfContents',
  group: 'block',
  atom: true,
  draggable: true,

  parseHTML() {
    return [{ tag: 'div[data-table-of-contents]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-table-of-contents': 'true' }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(TableOfContentsView);
  },
});
