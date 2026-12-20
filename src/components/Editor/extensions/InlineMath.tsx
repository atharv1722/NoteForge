import React, { useEffect, useMemo, useRef, useState } from 'react';
import { InputRule, mergeAttributes, Node } from '@tiptap/core';
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import katex from 'katex';
import { Check, Trash2 } from 'lucide-react';
import { useWorkspaceContext } from '../../../context/WorkspaceContext';

const InlineMathView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  deleteNode,
  editor,
  selected,
}) => {
  const { isPrintMode } = useWorkspaceContext();
  const latex = String(node.attrs.latex ?? '');
  const [editing, setEditing] = useState<boolean>(Boolean(node.attrs.autoEdit));
  const [draft, setDraft] = useState<string>(latex);
  const popoverRef = useRef<HTMLSpanElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(latex);
  }, [latex]);

  useEffect(() => {
    if (node.attrs.autoEdit) {
      updateAttributes({ autoEdit: false });
    }
  }, [node.attrs.autoEdit, updateAttributes]);

  useEffect(() => {
    if (!editing) return;
    setTimeout(() => inputRef.current?.focus(), 10);
    const handleOutside = (e: MouseEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target as globalThis.Node)
      ) {
        updateAttributes({ latex: draft.trim() || 'x' });
        setEditing(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [editing, draft, updateAttributes]);

  const renderedHtml = useMemo(() => {
    const source = (editing ? draft : latex).trim() || '\\square';
    return katex.renderToString(source, {
      throwOnError: false,
      displayMode: false,
      strict: 'ignore',
    });
  }, [editing, draft, latex]);

  const commit = () => {
    const clean = draft.trim();
    if (!clean) {
      deleteNode();
      return;
    }
    updateAttributes({ latex: clean, autoEdit: false });
    setEditing(false);
    editor.commands.focus();
  };

  return (
    <NodeViewWrapper
      as="span"
      ref={popoverRef}
      className="relative inline-block align-baseline mx-0.5"
    >
      <span
        role={isPrintMode ? undefined : 'button'}
        tabIndex={isPrintMode ? undefined : 0}
        onClick={(e) => {
          if (isPrintMode || !editor.isEditable) return;
          e.preventDefault();
          e.stopPropagation();
          setDraft(latex);
          setEditing(true);
        }}
        className={`inline-flex items-center px-1.5 py-0.5 rounded-md transition ${
          isPrintMode
            ? ''
            : selected || editing
            ? 'bg-accent/20 ring-1 ring-accent cursor-pointer'
            : 'hover:bg-hover cursor-pointer'
        }`}
        dangerouslySetInnerHTML={{ __html: renderedHtml }}
      />

      {editing && !isPrintMode && editor.isEditable && (
        <span
          contentEditable={false}
          className="no-print absolute left-0 top-full mt-2 z-50 w-80 rounded-xl bg-elevated border border-borderSubtle shadow-2xl p-3 block"
        >
          <span className="text-[11px] font-semibold uppercase tracking-wider text-textMuted block mb-1.5">
            Inline KaTeX Formula
          </span>
          <span className="flex items-center gap-1.5 mb-2">
            <input
              ref={inputRef}
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commit();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  setDraft(latex);
                  setEditing(false);
                  editor.commands.focus();
                }
              }}
              placeholder="e.g. O(n^2) or \Omega(n \log n)"
              className="flex-1 px-2.5 py-1.5 rounded-lg bg-canvas border border-borderSubtle font-mono text-xs text-textPrimary focus:outline-none focus:border-accent"
            />
            <button
              type="button"
              onClick={commit}
              title="Apply (Enter)"
              className="p-1.5 rounded-lg bg-accent text-white hover:opacity-90 transition"
            >
              <Check className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => deleteNode()}
              title="Delete formula"
              className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15 transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </span>
          <span className="block rounded-lg bg-canvas/80 border border-borderSubtle px-3 py-2 text-center overflow-x-auto">
            <span dangerouslySetInnerHTML={{ __html: renderedHtml }} />
          </span>
        </span>
      )}
    </NodeViewWrapper>
  );
};

export const InlineMath = Node.create({
  name: 'inlineMath',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      latex: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-latex') || '',
        renderHTML: (attrs) => ({ 'data-latex': attrs.latex }),
      },
      autoEdit: {
        default: false,
        rendered: false,
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-inline-math]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'span',
      mergeAttributes(HTMLAttributes, { 'data-inline-math': 'true' }),
    ];
  },

  addInputRules() {
    return [
      new InputRule({
        find: /(?:^|[\s(])\$([^$\n]+)\$$/,
        handler: ({ state, range, match }) => {
          const full = match[0];
          const formula = match[1]?.trim();
          if (!formula) return null;

          const leadingChar =
            full.startsWith(' ') || full.startsWith('(') || full.startsWith('\t')
              ? full[0]
              : '';
          const replaceFrom = leadingChar ? range.from + 1 : range.from;

          const node = this.type.create({ latex: formula, autoEdit: false });
          state.tr.replaceWith(replaceFrom, range.to, node);
        },
      }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(InlineMathView);
  },
});
