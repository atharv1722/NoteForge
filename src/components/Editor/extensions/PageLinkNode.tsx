import React from 'react';
import { mergeAttributes, Node } from '@tiptap/core';
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import { ArrowUpRight } from 'lucide-react';
import { PageIconView } from '../../Common/PageIconView';
import { useWorkspaceContext } from '../../../context/WorkspaceContext';

const PageLinkView: React.FC<NodeViewProps> = ({ node }) => {
  const { treeNodes, onNavigatePage, isPrintMode } = useWorkspaceContext();
  const pageId = String(node.attrs.pageId || '');
  const fallbackTitle = String(node.attrs.fallbackTitle || 'Untitled');

  const target = treeNodes.find((n) => n.id === pageId && !n.isTrashed);
  const title = target?.title || fallbackTitle;
  const icon = target?.icon || '📝';

  return (
    <NodeViewWrapper as="span" className="inline-block align-baseline mx-0.5">
      <button
        type="button"
        disabled={isPrintMode}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!isPrintMode && pageId) {
            onNavigatePage(pageId, { newTab: e.ctrlKey || e.metaKey });
          }
        }}
        onAuxClick={(e) => {
          if (e.button === 1 && !isPrintMode && pageId) {
            e.preventDefault();
            e.stopPropagation();
            onNavigatePage(pageId, { newTab: true });
          }
        }}
        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[0.92em] font-medium transition ${
          isPrintMode
            ? 'border-gray-300 bg-gray-100 text-gray-900'
            : 'border-borderSubtle bg-elevated hover:bg-hover hover:border-accent/50 text-textPrimary cursor-pointer'
        }`}
      >
        <PageIconView icon={icon} size="sm" className="text-accent" />
        <span className="underline decoration-borderStrong underline-offset-2">
          {title}
        </span>
        {!isPrintMode && (
          <ArrowUpRight className="w-3 h-3 text-textMuted shrink-0" />
        )}
      </button>
    </NodeViewWrapper>
  );
};

export const PageLinkNode = Node.create({
  name: 'pageLink',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      pageId: { default: '' },
      fallbackTitle: { default: 'Untitled' },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-page-link]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'span',
      mergeAttributes(HTMLAttributes, { 'data-page-link': 'true' }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(PageLinkView);
  },
});
