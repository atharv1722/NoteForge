import React from 'react';
import { InputRule, mergeAttributes, Node } from '@tiptap/core';
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import { TextSelection } from '@tiptap/pm/state';
import { ChevronRight } from 'lucide-react';
import { useWorkspaceContext } from '../../../context/WorkspaceContext';

export const ToggleSummary = Node.create({
  name: 'toggleSummary',
  content: 'inline*',
  defining: true,
  isolating: false,
  selectable: false,

  parseHTML() {
    return [{ tag: 'div[data-toggle-summary]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-toggle-summary': 'true',
        class: 'noteforge-toggle-summary',
      }),
      0,
    ];
  },
});

const ToggleBlockView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  editor,
}) => {
  const { isPrintMode, forceExpandAll } = useWorkspaceContext();
  const savedOpen = Boolean(node.attrs.open);
  const level = Number(node.attrs.level ?? 0);
  const effectiveOpen = isPrintMode || forceExpandAll ? true : savedOpen;

  const hiddenChildCount = Math.max(0, node.childCount - 1);

  return (
    <NodeViewWrapper
      data-toggle-block="true"
      data-open={effectiveOpen ? 'true' : 'false'}
      data-force-expand={isPrintMode || forceExpandAll ? 'true' : 'false'}
      data-level={String(level)}
      className={`noteforge-toggle-block group/toggle relative rounded-lg my-1.5 transition-colors ${
        effectiveOpen
          ? 'bg-transparent'
          : 'bg-hover/30 hover:bg-hover/50'
      }`}
    >
      <div className="flex items-start gap-1.5">
        <button
          type="button"
          contentEditable={false}
          aria-label={effectiveOpen ? 'Collapse toggle' : 'Expand toggle'}
          disabled={isPrintMode}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!isPrintMode && editor.isEditable) {
              updateAttributes({ open: !savedOpen });
            }
          }}
          className={`mt-1 w-6 h-6 rounded-md flex items-center justify-center text-textSecondary hover:text-textPrimary hover:bg-hover transition select-none shrink-0 ${
            level === 1 ? 'mt-2' : level === 2 ? 'mt-1.5' : 'mt-0.5'
          }`}
        >
          <ChevronRight
            className={`w-4 h-4 transition-transform duration-150 ${
              effectiveOpen ? 'rotate-90 text-accent' : 'rotate-0'
            }`}
          />
        </button>

        <div className="flex-1 min-w-0 pr-2 py-0.5">
          <NodeViewContent className="noteforge-toggle-content" />
          {!effectiveOpen && !isPrintMode && hiddenChildCount > 0 && (
            <button
              type="button"
              contentEditable={false}
              onClick={() => updateAttributes({ open: true })}
              className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-textMuted hover:text-accent transition select-none"
            >
              <span>
                {hiddenChildCount}{' '}
                {hiddenChildCount === 1 ? 'nested block' : 'nested blocks'} hidden — click to expand
              </span>
            </button>
          )}
        </div>

        {!isPrintMode && editor.isEditable && (
          <div
            contentEditable={false}
            className="no-print opacity-0 group-hover/toggle:opacity-100 transition-opacity flex items-center gap-0.5 pt-1 pr-1 select-none shrink-0"
          >
            {([0, 1, 2, 3] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                title={lvl === 0 ? 'Toggle List' : `Toggle Heading ${lvl}`}
                onClick={() => updateAttributes({ level: lvl })}
                className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition ${
                  level === lvl
                    ? 'bg-accent/20 text-accent'
                    : 'text-textMuted hover:text-textPrimary hover:bg-hover'
                }`}
              >
                {lvl === 0 ? 'T' : `H${lvl}`}
              </button>
            ))}
          </div>
        )}
      </div>
    </NodeViewWrapper>
  );
};

export const ToggleBlock = Node.create({
  name: 'toggleBlock',
  group: 'block',
  content: 'toggleSummary block+',
  defining: true,

  addAttributes() {
    return {
      open: {
        default: true,
        parseHTML: (el) => el.getAttribute('data-open') !== 'false',
        renderHTML: (attrs) => ({ 'data-open': attrs.open ? 'true' : 'false' }),
      },
      level: {
        default: 0,
        parseHTML: (el) => Number(el.getAttribute('data-level') || 0),
        renderHTML: (attrs) => ({ 'data-level': String(attrs.level ?? 0) }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-toggle-block]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-toggle-block': 'true' }),
      0,
    ];
  },

  addKeyboardShortcuts() {
    return {
      Enter: ({ editor }) => {
        const { state, view } = editor;
        const { selection } = state;
        const { $from } = selection;

        if ($from.parent.type.name !== 'toggleSummary') {
          return false;
        }

        // Find enclosing toggleBlock
        for (let d = $from.depth; d > 0; d--) {
          const ancestor = $from.node(d);
          if (ancestor.type.name === 'toggleBlock') {
            const togglePos = $from.before(d);
            const summaryNode = ancestor.firstChild;
            if (!summaryNode) return false;

            const tr = state.tr;
            // Ensure toggle opens when pressing Enter in summary
            if (!ancestor.attrs.open) {
              tr.setNodeMarkup(togglePos, undefined, {
                ...ancestor.attrs,
                open: true,
              });
            }

            // Position right after toggleSummary inside toggleBlock
            const firstBodyPos = togglePos + 1 + summaryNode.nodeSize;
            const secondChild = ancestor.childCount > 1 ? ancestor.child(1) : null;

            if (
              secondChild &&
              secondChild.type.name === 'paragraph' &&
              secondChild.content.size === 0
            ) {
              tr.setSelection(TextSelection.create(tr.doc, firstBodyPos + 1));
            } else {
              const pType = state.schema.nodes.paragraph;
              tr.insert(firstBodyPos, pType.create());
              tr.setSelection(TextSelection.create(tr.doc, firstBodyPos + 1));
            }

            view.dispatch(tr.scrollIntoView());
            return true;
          }
        }
        return false;
      },

      Backspace: ({ editor }) => {
        const { state, view } = editor;
        const { selection } = state;
        if (!selection.empty) return false;
        const { $from } = selection;

        if (
          $from.parent.type.name === 'toggleSummary' &&
          $from.parentOffset === 0 &&
          $from.parent.content.size === 0
        ) {
          for (let d = $from.depth; d > 0; d--) {
            const ancestor = $from.node(d);
            if (ancestor.type.name === 'toggleBlock') {
              if (
                ancestor.childCount === 2 &&
                ancestor.child(1).type.name === 'paragraph' &&
                ancestor.child(1).content.size === 0
              ) {
                const pos = $from.before(d);
                const tr = state.tr.replaceWith(
                  pos,
                  pos + ancestor.nodeSize,
                  state.schema.nodes.paragraph.create()
                );
                tr.setSelection(TextSelection.create(tr.doc, pos + 1));
                view.dispatch(tr);
                return true;
              }
            }
          }
        }
        return false;
      },
    };
  },

  addInputRules() {
    return [
      new InputRule({
        find: /^>>\s$/,
        handler: ({ state, range }) => {
          const { tr, schema } = state;
          const toggleType = schema.nodes.toggleBlock;
          const summaryType = schema.nodes.toggleSummary;
          const paragraphType = schema.nodes.paragraph;
          if (!toggleType || !summaryType || !paragraphType) return null;

          const $start = state.doc.resolve(range.from);
          const blockStart = $start.before($start.depth);
          const blockEnd = $start.after($start.depth);

          const node = toggleType.create(
            { open: true, level: 0 },
            [summaryType.create(), paragraphType.create()]
          );
          tr.replaceWith(blockStart, blockEnd, node);
          tr.setSelection(TextSelection.create(tr.doc, blockStart + 2));
        },
      }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ToggleBlockView);
  },
});
