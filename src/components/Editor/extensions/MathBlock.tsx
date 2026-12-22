import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { InputRule, mergeAttributes, Node } from '@tiptap/core';
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import katex from 'katex';
import { Check, FunctionSquare, Trash2 } from 'lucide-react';
import { useWorkspaceContext } from '../../../context/WorkspaceContext';

const STEM_SNIPPETS: Array<{ label: string; snippet: string }> = [
  { label: 'Fraction', snippet: '\\frac{a}{b}' },
  { label: 'Summation', snippet: '\\sum_{k=1}^{n} ' },
  { label: 'Integral', snippet: '\\int_{0}^{\\infty} ' },
  { label: 'Big-O', snippet: '\\mathcal{O}(n^2)' },
  { label: 'Omega', snippet: '\\Omega(n \\log n)' },
  { label: '2×2 Matrix', snippet: '\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}' },
];

const MathBlockView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  deleteNode,
  editor,
  selected,
}) => {
  const { isPrintMode } = useWorkspaceContext();
  const latex = String(node.attrs.latex ?? '');
  const [editing, setEditing] = useState<boolean>(
    Boolean(node.attrs.autoEdit) || !latex.trim()
  );
  const [draft, setDraft] = useState<string>(latex);
  const [popoverPos, setPopoverPos] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);

  const blockRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setDraft(latex);
  }, [latex]);

  useEffect(() => {
    if (node.attrs.autoEdit) {
      updateAttributes({ autoEdit: false });
    }
  }, [node.attrs.autoEdit, updateAttributes]);

  const recomputePosition = useCallback(() => {
    const el = blockRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popoverWidth = Math.min(520, Math.max(340, rect.width));
    const popoverHeight = 250;
    const centerLeft = rect.left + (rect.width - popoverWidth) / 2;
    const left = Math.max(
      12,
      Math.min(centerLeft, window.innerWidth - popoverWidth - 12)
    );
    const spaceBelow = window.innerHeight - rect.bottom;
    const top =
      spaceBelow < popoverHeight + 12 && rect.top > popoverHeight + 12
        ? rect.top - popoverHeight - 8
        : rect.bottom + 8;

    setPopoverPos({ top: Math.max(12, top), left, width: popoverWidth });
  }, []);

  useEffect(() => {
    if (!editing || isPrintMode) {
      setPopoverPos(null);
      return;
    }
    recomputePosition();
    setTimeout(() => textareaRef.current?.focus(), 15);

    const onOutside = (e: MouseEvent) => {
      const target = e.target as globalThis.Node;
      if (
        popoverRef.current &&
        !popoverRef.current.contains(target) &&
        !(blockRef.current && blockRef.current.contains(target))
      ) {
        updateAttributes({ latex: draft.trim(), autoEdit: false });
        setEditing(false);
      }
    };
    const onViewport = () => recomputePosition();

    document.addEventListener('mousedown', onOutside);
    window.addEventListener('resize', onViewport);
    window.addEventListener('scroll', onViewport, true);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('resize', onViewport);
      window.removeEventListener('scroll', onViewport, true);
    };
  }, [editing, isPrintMode, draft, updateAttributes, recomputePosition]);

  const renderedHtml = useMemo(() => {
    const source =
      (editing ? draft : latex).trim() ||
      '\\text{Click to add a LaTeX equation}';
    return katex.renderToString(source, {
      throwOnError: false,
      displayMode: true,
      strict: 'ignore',
    });
  }, [editing, draft, latex]);

  const handleCommit = () => {
    updateAttributes({ latex: draft.trim(), autoEdit: false });
    setEditing(false);
    editor.commands.focus();
  };

  return (
    <NodeViewWrapper className="noteforge-math-block noteforge-avoid-break my-2.5">
      <div
        ref={blockRef}
        onClick={() => {
          if (!isPrintMode && editor.isEditable && !editing) {
            setDraft(latex);
            setEditing(true);
          }
        }}
        className={`rounded-md transition px-3 py-2.5 ${
          isPrintMode
            ? 'bg-transparent py-2'
            : editing || selected
            ? 'bg-hover/70 cursor-pointer'
            : 'bg-transparent hover:bg-hover/50 cursor-pointer'
        }`}
      >
        <div
          className={`noteforge-math-scroll whitespace-normal text-center py-0.5 ${
            !latex.trim() && !editing ? 'text-textMuted text-sm' : ''
          }`}
          dangerouslySetInnerHTML={{ __html: renderedHtml }}
        />
      </div>

      {editing &&
        popoverPos &&
        !isPrintMode &&
        editor.isEditable &&
        createPortal(
          <div
            ref={popoverRef}
            contentEditable={false}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: popoverPos.top,
              left: popoverPos.left,
              width: popoverPos.width,
              zIndex: 9999,
            }}
            className="no-print rounded-xl notion-popover p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between flex-wrap gap-1.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-textSecondary">
                <FunctionSquare className="w-3.5 h-3.5 text-accent" />
                Block Equation (KaTeX)
              </span>
              <div className="flex items-center gap-1 flex-wrap">
                {STEM_SNIPPETS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      const next = `${draft}${draft && !draft.endsWith(' ') ? ' ' : ''}${item.snippet}`;
                      setDraft(next);
                      updateAttributes({ latex: next });
                      textareaRef.current?.focus();
                    }}
                    className="px-2 py-0.5 rounded bg-hover text-[11px] text-textSecondary hover:text-textPrimary transition"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              ref={textareaRef}
              rows={3}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                updateAttributes({ latex: e.target.value });
              }}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  handleCommit();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  handleCommit();
                }
              }}
              placeholder="\int_{-\infty}^{\infty} e^{-x^2}\,dx = \sqrt{\pi}"
              className="w-full rounded-lg bg-canvas border border-borderSubtle px-3 py-2 font-mono text-xs text-textPrimary placeholder:text-textMuted focus:outline-none focus:border-accent resize-y"
            />

            <div className="noteforge-math-scroll whitespace-normal text-center rounded-lg bg-canvas/70 border border-borderSubtle px-3 py-2">
              <div dangerouslySetInnerHTML={{ __html: renderedHtml }} />
            </div>

            <div className="flex items-center justify-between text-[11px] text-textMuted">
              <span>Ctrl+Enter or Done to save</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => deleteNode()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[var(--notion-text-red)] hover:bg-hover transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
                <button
                  type="button"
                  onClick={handleCommit}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-accent text-white font-medium hover:opacity-90 transition"
                >
                  <Check className="w-3.5 h-3.5" />
                  Done
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </NodeViewWrapper>
  );
};

export const MathBlock = Node.create({
  name: 'mathBlock',
  group: 'block',
  atom: true,
  draggable: true,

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
    return [{ tag: 'div[data-math-block]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-math-block': 'true' }),
    ];
  },

  addInputRules() {
    return [
      new InputRule({
        find: /^\$\$\s$/,
        handler: ({ state, range }) => {
          const $start = state.doc.resolve(range.from);
          const blockStart = $start.before($start.depth);
          const blockEnd = $start.after($start.depth);
          const node = this.type.create({ latex: '', autoEdit: true });
          state.tr.replaceWith(blockStart, blockEnd, node);
        },
      }),
      new InputRule({
        find: /^\$\$([^$]+)\$\$$/,
        handler: ({ state, range, match }) => {
          const formula = match[1]?.trim() || '';
          const $start = state.doc.resolve(range.from);
          const blockStart = $start.before($start.depth);
          const blockEnd = $start.after($start.depth);
          const node = this.type.create({ latex: formula, autoEdit: false });
          state.tr.replaceWith(blockStart, blockEnd, node);
        },
      }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(MathBlockView);
  },
});
