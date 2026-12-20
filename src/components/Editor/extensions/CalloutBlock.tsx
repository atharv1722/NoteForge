import React, { useState } from 'react';
import { mergeAttributes, Node } from '@tiptap/core';
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import { useWorkspaceContext } from '../../../context/WorkspaceContext';

const CALLOUT_ICONS = ['💡', '📘', '⚠️', '🧠', '⚡', '📡', '🧮', '🔬', '✅', '📌'];

type CalloutVariant = 'info' | 'warning' | 'success' | 'purple' | 'neutral';

const VARIANT_STYLES: Record<
  CalloutVariant,
  { container: string; printContainer: string; dot: string }
> = {
  info: {
    container: 'bg-blue-500/10 border-blue-500/30',
    printContainer: 'bg-[#EFF6FF] border-[#BFDBFE]',
    dot: 'bg-blue-500',
  },
  warning: {
    container: 'bg-amber-500/10 border-amber-500/30',
    printContainer: 'bg-[#FFFBEB] border-[#FDE68A]',
    dot: 'bg-amber-500',
  },
  success: {
    container: 'bg-emerald-500/10 border-emerald-500/30',
    printContainer: 'bg-[#ECFDF5] border-[#A7F3D0]',
    dot: 'bg-emerald-500',
  },
  purple: {
    container: 'bg-purple-500/10 border-purple-500/30',
    printContainer: 'bg-[#FAF5FF] border-[#E9D5FF]',
    dot: 'bg-purple-500',
  },
  neutral: {
    container: 'bg-elevated border-borderSubtle',
    printContainer: 'bg-[#F8FAFC] border-[#CBD5E1]',
    dot: 'bg-slate-400',
  },
};

const CalloutBlockView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  editor,
}) => {
  const { isPrintMode } = useWorkspaceContext();
  const [iconMenuOpen, setIconMenuOpen] = useState(false);

  const icon = String(node.attrs.icon || '💡');
  const variant = ((node.attrs.variant as CalloutVariant) || 'info');
  const styleSet = VARIANT_STYLES[variant] ?? VARIANT_STYLES.info;

  return (
    <NodeViewWrapper
      className={`noteforge-callout-block noteforge-avoid-break group/callout relative my-3 rounded-xl border px-4 py-3.5 flex items-start gap-3 ${
        isPrintMode ? styleSet.printContainer : styleSet.container
      }`}
    >
      <div contentEditable={false} className="relative select-none shrink-0 mt-0.5">
        <button
          type="button"
          disabled={isPrintMode || !editor.isEditable}
          onClick={() => setIconMenuOpen((prev) => !prev)}
          title="Change callout icon"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-lg hover:bg-black/10 dark:hover:bg-white/10 transition"
        >
          {icon}
        </button>

        {iconMenuOpen && !isPrintMode && (
          <div className="no-print absolute left-0 top-full mt-1.5 z-50 p-2 rounded-xl bg-elevated border border-borderSubtle shadow-2xl grid grid-cols-5 gap-1 w-44">
            {CALLOUT_ICONS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => {
                  updateAttributes({ icon: em });
                  setIconMenuOpen(false);
                }}
                className="w-7 h-7 rounded-md hover:bg-hover flex items-center justify-center text-base"
              >
                {em}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex-1 min-w-0">
        <NodeViewContent className="noteforge-callout-content" />
      </div>

      {!isPrintMode && editor.isEditable && (
        <div
          contentEditable={false}
          className="no-print opacity-0 group-hover/callout:opacity-100 transition-opacity flex items-center gap-1.5 pt-1 select-none"
        >
          {(Object.keys(VARIANT_STYLES) as CalloutVariant[]).map((v) => (
            <button
              key={v}
              type="button"
              title={`Theme: ${v}`}
              onClick={() => updateAttributes({ variant: v })}
              className={`w-3 h-3 rounded-full ${VARIANT_STYLES[v].dot} ${
                variant === v ? 'ring-2 ring-offset-1 ring-offset-canvas ring-white' : 'opacity-60 hover:opacity-100'
              }`}
            />
          ))}
        </div>
      )}
    </NodeViewWrapper>
  );
};

export const CalloutBlock = Node.create({
  name: 'calloutBlock',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      icon: { default: '💡' },
      variant: { default: 'info' },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-callout-block]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-callout-block': 'true' }),
      0,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CalloutBlockView);
  },
});
