import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
  const [popoverPos, setPopoverPos] = useState<{
    top: number;
    left: number;
    above: boolean;
  } | null>(null);
  const triggerRef = useRef<HTMLSpanElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(latex);
  }, [latex]);

  useEffect(() => {
    if (node.attrs.autoEdit) {
      updateAttributes({ autoEdit: false });
    }
  }, [node.attrs.autoEdit, updateAttributes]);

  const recomputePosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    if (!triggerEl) return;
    const rect = triggerEl.getBoundingClientRect();
    const editorEl = triggerEl.closest('.noteforge-editor') as HTMLElement | null;
    const bounds = editorEl
      ? editorEl.getBoundingClientRect()
      : { left: 12, right: window.innerWidth - 12 };

    const popoverWidth = 320;
    const popoverHeight = 148;
    const minLeft = Math.max(12, bounds.left);
    const maxLeft = Math.min(
      window.innerWidth - popoverWidth - 12,
      Math.max(minLeft, bounds.right - popoverWidth)
    );
    const left = Math.max(minLeft, Math.min(rect.left, maxLeft));

    const spaceBelow = window.innerHeight - rect.bottom;
    const above = spaceBelow < popoverHeight + 12 && rect.top > popoverHeight + 12;
    const top = above ? rect.top - popoverHeight - 8 : rect.bottom + 8;

    setPopoverPos({ top: Math.max(12, top), left, above });
  }, []);

  useEffect(() => {
    if (!editing) {
      setPopoverPos(null);
      return;
    }
    recomputePosition();
    setTimeout(() => inputRef.current?.focus(), 10);

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as globalThis.Node;
      if (
        popoverRef.current &&
        !popoverRef.current.contains(target) &&
        !(triggerRef.current && triggerRef.current.contains(target))
      ) {
        updateAttributes({ latex: draft.trim() || 'x' });
        setEditing(false);
      }
    };
    const onViewportChange = () => recomputePosition();

    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [editing, draft, updateAttributes, recomputePosition]);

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
      className="relative inline-block align-baseline mx-0.5"
    >
      <span
        ref={triggerRef}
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

      {editing &&
        popoverPos &&
        !isPrintMode &&
        editor.isEditable &&
        createPortal(
          <div
            ref={popoverRef}
            contentEditable={false}
            style={{
              position: 'fixed',
              top: popoverPos.top,
              left: popoverPos.left,
              zIndex: 9999,
            }}
            className="no-print w-80 rounded-xl notion-popover p-3 block"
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
                className="p-1.5 rounded-lg text-[var(--notion-text-red)] hover:bg-hover transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </span>
            <span className="block rounded-lg bg-canvas/80 border border-borderSubtle px-3 py-2 text-center overflow-x-auto">
              <span dangerouslySetInnerHTML={{ __html: renderedHtml }} />
            </span>
          </div>,
          document.body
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
