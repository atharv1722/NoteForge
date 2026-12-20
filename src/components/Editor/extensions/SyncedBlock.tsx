import React, { useEffect, useState } from 'react';
import { mergeAttributes, Node, type JSONContent } from '@tiptap/core';
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Fragment, Node as PMNode } from '@tiptap/pm/model';
import { Check, Copy, Link2Off, RefreshCw } from 'lucide-react';
import { useWorkspaceContext } from '../../../context/WorkspaceContext';

// Lightweight workspace-wide synced block registry for cross-page mirroring
type SyncedPayload = { syncId: string; jsonContent: JSONContent[]; sourceEditorId: string };
const syncedRegistry = new Map<string, JSONContent[]>();
const syncListeners = new Set<(payload: SyncedPayload) => void>();

export function makeSyncId(): string {
  return `sync_${Date.now().toString(36)}_${Math.random().toString(16).slice(2, 7)}`;
}

const SYNC_PLUGIN_KEY = new PluginKey('noteforgeSyncedBlockMirror');

const SyncedBlockView: React.FC<NodeViewProps> = ({
  node,
  getPos,
  editor,
}) => {
  const { isPrintMode } = useWorkspaceContext();
  const syncId = String(node.attrs.syncId || '');
  const [instanceCount, setInstanceCount] = useState(1);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    const countInstances = () => {
      let count = 0;
      editor.state.doc.descendants((n) => {
        if (n.type.name === 'syncedBlock' && n.attrs.syncId === syncId) {
          count++;
        }
        return true;
      });
      setInstanceCount(Math.max(1, count));
    };
    countInstances();
    editor.on('update', countInstances);
    return () => {
      editor.off('update', countInstances);
    };
  }, [editor, syncId]);

  const handleDuplicateSynced = () => {
    const pos = typeof getPos === 'function' ? getPos() : null;
    if (pos === null || pos === undefined) return;
    const { state, view } = editor;
    const current = state.doc.nodeAt(pos);
    if (!current) return;

    const linkedClone = current.type.create(
      { syncId: current.attrs.syncId },
      current.content
    );
    view.dispatch(state.tr.insert(pos + current.nodeSize, linkedClone));
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1600);
  };

  const handleUnsync = () => {
    const pos = typeof getPos === 'function' ? getPos() : null;
    if (pos === null || pos === undefined) return;
    const { state, view } = editor;
    const current = state.doc.nodeAt(pos);
    if (!current) return;

    view.dispatch(
      state.tr.replaceWith(pos, pos + current.nodeSize, current.content)
    );
  };

  return (
    <NodeViewWrapper
      data-synced-block="true"
      data-sync-id={syncId}
      className={`noteforge-synced-block group/sync relative my-3 rounded-lg transition ${
        isPrintMode
          ? ''
          : 'border border-[var(--notion-text-red)]/35 hover:border-[var(--notion-text-red)]/65 bg-canvas/30 px-3.5 py-2.5'
      }`}
    >
      {!isPrintMode && editor.isEditable && (
        <div
          contentEditable={false}
          className="no-print opacity-0 group-hover/sync:opacity-100 focus-within:opacity-100 transition-opacity flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-borderSubtle/70 text-[11px] select-none"
        >
          <span className="inline-flex items-center gap-1.5 text-[var(--notion-text-red)] font-medium">
            <RefreshCw className="w-3 h-3" />
            <span>
              Synced block
              {instanceCount > 1 ? ` · ${instanceCount} instances` : ''}
            </span>
          </span>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleDuplicateSynced}
              title="Insert a linked synced copy below"
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-hover text-textSecondary hover:text-textPrimary transition"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3 h-3 text-[var(--notion-text-green)]" />
                  <span>Synced copy added</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copy &amp; sync</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleUnsync}
              title="Unsync into normal blocks"
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-hover text-textMuted hover:text-textPrimary transition"
            >
              <Link2Off className="w-3 h-3" />
              <span>Unsync</span>
            </button>
          </div>
        </div>
      )}

      <NodeViewContent className="noteforge-synced-content" />
    </NodeViewWrapper>
  );
};

export const SyncedBlock = Node.create({
  name: 'syncedBlock',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      syncId: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-sync-id') || makeSyncId(),
        renderHTML: (attrs) => ({
          'data-sync-id': attrs.syncId || makeSyncId(),
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-synced-block]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-synced-block': 'true' }),
      0,
    ];
  },

  addProseMirrorPlugins() {
    const editorInstanceId = `ed_${Math.random().toString(16).slice(2, 8)}`;

    return [
      new Plugin({
        key: SYNC_PLUGIN_KEY,
        view: (view) => {
          // On mount, pull any newer workspace-synced content for matching syncIds
          const onExternalSync = (payload: SyncedPayload) => {
            if (payload.sourceEditorId === editorInstanceId) return;
            const { state } = view;
            const replacements: Array<{ pos: number; size: number }> = [];
            state.doc.descendants((node, pos) => {
              if (
                node.type.name === 'syncedBlock' &&
                node.attrs.syncId === payload.syncId
              ) {
                replacements.push({ pos, size: node.nodeSize });
              }
              return true;
            });
            if (replacements.length === 0) return;

            try {
              const nodes = payload.jsonContent.map((j) =>
                PMNode.fromJSON(state.schema, j)
              );
              const frag = Fragment.from(nodes);
              const tr = state.tr;
              for (let i = replacements.length - 1; i >= 0; i--) {
                const r = replacements[i];
                const existing = tr.doc.nodeAt(r.pos);
                if (existing && !existing.content.eq(frag)) {
                  tr.replaceWith(r.pos + 1, r.pos + existing.nodeSize - 1, frag);
                }
              }
              if (tr.docChanged) {
                tr.setMeta(SYNC_PLUGIN_KEY, true);
                view.dispatch(tr);
              }
            } catch {
              // Ignore malformed external payload
            }
          };

          syncListeners.add(onExternalSync);
          return {
            destroy: () => {
              syncListeners.delete(onExternalSync);
            },
          };
        },
        appendTransaction(transactions, oldState, newState) {
          if (
            transactions.some((tr) => tr.getMeta(SYNC_PLUGIN_KEY)) ||
            !transactions.some((tr) => tr.docChanged)
          ) {
            return null;
          }

          // Collect old synced blocks by syncId
          const oldMap = new Map<string, PMNode[]>();
          oldState.doc.descendants((node) => {
            if (node.type.name === 'syncedBlock' && node.attrs.syncId) {
              const id = String(node.attrs.syncId);
              const list = oldMap.get(id) ?? [];
              list.push(node);
              oldMap.set(id, list);
            }
            return true;
          });

          // Collect new synced blocks with positions
          const newMap = new Map<
            string,
            Array<{ node: PMNode; pos: number }>
          >();
          newState.doc.descendants((node, pos) => {
            if (node.type.name === 'syncedBlock' && node.attrs.syncId) {
              const id = String(node.attrs.syncId);
              const list = newMap.get(id) ?? [];
              list.push({ node, pos });
              newMap.set(id, list);
            }
            return true;
          });

          let tr = newState.tr;
          let changed = false;

          for (const [syncId, entries] of newMap.entries()) {
            const oldEntries = oldMap.get(syncId) ?? [];
            // Find which entry changed compared to oldState
            let sourceEntry = entries.find((entry, idx) => {
              const prev = oldEntries[idx];
              return !prev || !prev.content.eq(entry.node.content);
            });
            if (!sourceEntry) continue;

            const canonicalContent = sourceEntry.node.content;
            const jsonArr = canonicalContent.toJSON() as JSONContent[] | null;
            if (Array.isArray(jsonArr)) {
              syncedRegistry.set(syncId, jsonArr);
              syncListeners.forEach((fn) =>
                fn({
                  syncId,
                  jsonContent: jsonArr,
                  sourceEditorId: editorInstanceId,
                })
              );
            }

            if (entries.length < 2) continue;

            // Mirror to all other instances in reverse doc order so positions stay valid
            for (let i = entries.length - 1; i >= 0; i--) {
              const target = entries[i];
              if (target.pos === sourceEntry.pos) continue;
              if (!target.node.content.eq(canonicalContent)) {
                const mappedPos = tr.mapping.map(target.pos);
                const liveNode = tr.doc.nodeAt(mappedPos);
                if (liveNode && liveNode.type.name === 'syncedBlock') {
                  tr = tr.replaceWith(
                    mappedPos + 1,
                    mappedPos + liveNode.nodeSize - 1,
                    canonicalContent
                  );
                  changed = true;
                }
              }
            }
          }

          if (changed) {
            tr.setMeta(SYNC_PLUGIN_KEY, true);
            return tr;
          }
          return null;
        },
      }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(SyncedBlockView);
  },
});

export function createSyncedBlockContent(existingSyncId?: string): JSONContent {
  const syncId = existingSyncId || makeSyncId();
  const cached = existingSyncId ? syncedRegistry.get(existingSyncId) : null;
  return {
    type: 'syncedBlock',
    attrs: { syncId },
    content:
      Array.isArray(cached) && cached.length > 0
        ? cached
        : [{ type: 'paragraph' }],
  };
}
