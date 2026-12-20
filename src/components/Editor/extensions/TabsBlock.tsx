import React, { useEffect, useRef, useState } from 'react';
import { mergeAttributes, Node } from '@tiptap/core';
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import { ChevronLeft, ChevronRight, Plus, Trash2, X } from 'lucide-react';
import { useWorkspaceContext } from '../../../context/WorkspaceContext';

function makeTabPanelId(): string {
  return `tp_${Date.now().toString(36)}_${Math.random().toString(16).slice(2, 6)}`;
}

export const TabPanel = Node.create({
  name: 'tabPanel',
  content: 'block+',
  defining: true,
  isolating: true,

  addAttributes() {
    return {
      tabId: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-tab-id') || makeTabPanelId(),
        renderHTML: (attrs) => ({ 'data-tab-id': attrs.tabId || '' }),
      },
      title: {
        default: 'Tab',
        parseHTML: (el) => el.getAttribute('data-tab-title') || 'Tab',
        renderHTML: (attrs) => ({ 'data-tab-title': attrs.title || 'Tab' }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-tab-panel]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-tab-panel': 'true',
        class: 'noteforge-tab-panel',
      }),
      0,
    ];
  },
});

const TabsBlockView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  getPos,
  editor,
  deleteNode,
}) => {
  const { isPrintMode } = useWorkspaceContext();
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const contentHostRef = useRef<HTMLDivElement>(null);

  const panels: Array<{ id: string; title: string; index: number }> = [];
  for (let i = 0; i < node.childCount; i++) {
    const child = node.child(i);
    panels.push({
      id: String(child.attrs.tabId || `tab_${i}`),
      title: String(child.attrs.title || `Tab ${i + 1}`),
      index: i,
    });
  }

  const activeTabId =
    panels.some((p) => p.id === node.attrs.activeTabId)
      ? String(node.attrs.activeTabId)
      : panels[0]?.id ?? '';

  const activeIndex = Math.max(
    0,
    panels.findIndex((p) => p.id === activeTabId)
  );

  useEffect(() => {
    const host = contentHostRef.current;
    if (!host) return;
    const panelEls = host.querySelectorAll<HTMLElement>(
      ':scope > .noteforge-tabs-content > div > [data-tab-panel], :scope > .noteforge-tabs-content > [data-tab-panel]'
    );
    panelEls.forEach((el, idx) => {
      const panelId = el.getAttribute('data-tab-id');
      const isMatch = panelId ? panelId === activeTabId : idx === activeIndex;
      if (isPrintMode || isMatch) {
        el.style.display = '';
      } else {
        el.style.display = 'none';
      }
    });
  }, [activeTabId, activeIndex, node.childCount, isPrintMode]);

  const handleAddTab = () => {
    const pos = typeof getPos === 'function' ? getPos() : null;
    if (pos === null || pos === undefined) return;
    const { state, view } = editor;
    const tabsNode = state.doc.nodeAt(pos);
    if (!tabsNode) return;

    const newId = makeTabPanelId();
    const newPanel = state.schema.nodes.tabPanel.create(
      { tabId: newId, title: `Section ${tabsNode.childCount + 1}` },
      state.schema.nodes.paragraph.create()
    );
    const tr = state.tr.insert(pos + tabsNode.nodeSize - 1, newPanel);
    tr.setNodeMarkup(pos, undefined, { ...tabsNode.attrs, activeTabId: newId });
    view.dispatch(tr);
  };

  const commitRename = (panelIndex: number) => {
    const clean = renameDraft.trim() || `Tab ${panelIndex + 1}`;
    const pos = typeof getPos === 'function' ? getPos() : null;
    if (pos !== null && pos !== undefined) {
      const { state, view } = editor;
      const tabsNode = state.doc.nodeAt(pos);
      if (tabsNode && panelIndex < tabsNode.childCount) {
        let offset = pos + 1;
        for (let i = 0; i < panelIndex; i++) {
          offset += tabsNode.child(i).nodeSize;
        }
        const target = tabsNode.child(panelIndex);
        view.dispatch(
          state.tr.setNodeMarkup(offset, undefined, {
            ...target.attrs,
            title: clean,
          })
        );
      }
    }
    setRenamingId(null);
  };

  const handleDeleteTab = (panelIndex: number) => {
    if (panels.length <= 1) {
      deleteNode();
      return;
    }
    const pos = typeof getPos === 'function' ? getPos() : null;
    if (pos === null || pos === undefined) return;
    const { state, view } = editor;
    const tabsNode = state.doc.nodeAt(pos);
    if (!tabsNode || panelIndex >= tabsNode.childCount) return;

    let offset = pos + 1;
    for (let i = 0; i < panelIndex; i++) {
      offset += tabsNode.child(i).nodeSize;
    }
    const target = tabsNode.child(panelIndex);
    const tr = state.tr.delete(offset, offset + target.nodeSize);

    const remaining = panels.filter((_, i) => i !== panelIndex);
    const nextActive =
      remaining[Math.min(panelIndex, remaining.length - 1)]?.id ?? '';
    tr.setNodeMarkup(pos, undefined, {
      ...tabsNode.attrs,
      activeTabId: nextActive,
    });
    view.dispatch(tr);
  };

  const handleMoveTab = (panelIndex: number, dir: -1 | 1) => {
    const targetIndex = panelIndex + dir;
    if (targetIndex < 0 || targetIndex >= panels.length) return;
    const pos = typeof getPos === 'function' ? getPos() : null;
    if (pos === null || pos === undefined) return;
    const { state, view } = editor;
    const tabsNode = state.doc.nodeAt(pos);
    if (!tabsNode) return;

    const children = [];
    for (let i = 0; i < tabsNode.childCount; i++) {
      children.push(tabsNode.child(i));
    }
    const [moved] = children.splice(panelIndex, 1);
    children.splice(targetIndex, 0, moved);

    const replacement = tabsNode.type.create({ ...tabsNode.attrs }, children);
    view.dispatch(state.tr.replaceWith(pos, pos + tabsNode.nodeSize, replacement));
  };

  return (
    <NodeViewWrapper
      data-tabs-block="true"
      data-active-tab-index={String(activeIndex)}
      className="noteforge-tabs-block noteforge-avoid-break group/tabs my-3 rounded-lg border border-borderSubtle bg-canvas/40"
    >
      {/* Horizontal Tab Header */}
      {!isPrintMode && (
        <div
          contentEditable={false}
          className="no-print flex items-center justify-between gap-1 px-2 pt-1.5 border-b border-borderSubtle select-none overflow-x-auto"
        >
          <div className="flex items-center gap-0.5 min-w-0">
            {panels.map((panel, idx) => {
              const isActive = panel.id === activeTabId;
              const isRenaming = renamingId === panel.id;
              return (
                <div
                  key={panel.id}
                  onClick={() => updateAttributes({ activeTabId: panel.id })}
                  onDoubleClick={() => {
                    if (!editor.isEditable) return;
                    setRenameDraft(panel.title);
                    setRenamingId(panel.id);
                  }}
                  className={`group/tab relative flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-t-md cursor-pointer transition border-b-2 -mb-px ${
                    isActive
                      ? 'border-accent text-textPrimary font-medium bg-hover/50'
                      : 'border-transparent text-textSecondary hover:text-textPrimary hover:bg-hover/40'
                  }`}
                >
                  {isRenaming ? (
                    <input
                      type="text"
                      value={renameDraft}
                      autoFocus
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onBlur={() => commitRename(idx)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          commitRename(idx);
                        } else if (e.key === 'Escape') {
                          setRenamingId(null);
                        }
                      }}
                      className="w-24 px-1 py-0 rounded bg-canvas border border-accent text-xs text-textPrimary focus:outline-none"
                    />
                  ) : (
                    <span className="truncate max-w-[140px]" title="Double-click to rename">
                      {panel.title}
                    </span>
                  )}

                  {editor.isEditable && !isRenaming && (
                    <span className="opacity-0 group-hover/tab:opacity-100 inline-flex items-center gap-0.5 transition-opacity">
                      {idx > 0 && (
                        <button
                          type="button"
                          title="Move tab left"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveTab(idx, -1);
                          }}
                          className="p-0.5 rounded hover:bg-active text-textMuted hover:text-textPrimary"
                        >
                          <ChevronLeft className="w-2.5 h-2.5" />
                        </button>
                      )}
                      {idx < panels.length - 1 && (
                        <button
                          type="button"
                          title="Move tab right"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveTab(idx, 1);
                          }}
                          className="p-0.5 rounded hover:bg-active text-textMuted hover:text-textPrimary"
                        >
                          <ChevronRight className="w-2.5 h-2.5" />
                        </button>
                      )}
                      {panels.length > 1 && (
                        <button
                          type="button"
                          title="Delete tab"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteTab(idx);
                          }}
                          className="p-0.5 rounded hover:bg-active text-textMuted hover:text-[var(--notion-text-red)]"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      )}
                    </span>
                  )}
                </div>
              );
            })}

            {editor.isEditable && (
              <button
                type="button"
                onClick={handleAddTab}
                title="Add tab"
                className="ml-1 p-1 rounded-md text-textMuted hover:text-textPrimary hover:bg-hover transition shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {editor.isEditable && (
            <button
              type="button"
              onClick={() => deleteNode()}
              title="Delete tabs block"
              className="opacity-0 group-hover/tabs:opacity-100 p-1 rounded text-textMuted hover:text-[var(--notion-text-red)] hover:bg-hover transition shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Active Panel Content */}
      <div ref={contentHostRef} className="p-3.5">
        <NodeViewContent className="noteforge-tabs-content" />
      </div>
    </NodeViewWrapper>
  );
};

export const TabsBlock = Node.create({
  name: 'tabsBlock',
  group: 'block',
  content: 'tabPanel+',
  defining: true,

  addAttributes() {
    return {
      activeTabId: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-active-tab-id') || '',
        renderHTML: (attrs) => ({
          'data-active-tab-id': attrs.activeTabId || '',
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-tabs-block]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-tabs-block': 'true' }),
      0,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(TabsBlockView);
  },
});

export function createTabsContent() {
  const id1 = makeTabPanelId();
  const id2 = makeTabPanelId();
  return {
    type: 'tabsBlock',
    attrs: { activeTabId: id1 },
    content: [
      {
        type: 'tabPanel',
        attrs: { tabId: id1, title: 'Overview' },
        content: [{ type: 'paragraph' }],
      },
      {
        type: 'tabPanel',
        attrs: { tabId: id2, title: 'Details' },
        content: [{ type: 'paragraph' }],
      },
    ],
  };
}
