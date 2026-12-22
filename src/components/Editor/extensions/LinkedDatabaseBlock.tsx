import React, { useMemo, useState } from 'react';
import { mergeAttributes, Node } from '@tiptap/core';
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import { ArrowUpRight, Database, RefreshCw, Trash2 } from 'lucide-react';
import type {
  DatabaseData,
  DatabasePropertySchema,
  DatabaseRow,
  DatabaseViewConfig,
} from '../../../../shared/types';
import { useWorkspaceContext } from '../../../context/WorkspaceContext';
import {
  databaseStore,
  useDatabaseRegistry,
} from '../../../database/databaseStore';
import { getRowTitle, makeDbId } from '../../../database/databaseHelpers';
import { storage } from '../../../storage';
import { DatabaseWorkspaceView } from '../../Database/DatabaseWorkspaceView';

function createInitialLinkedViews(
  properties: DatabasePropertySchema[]
): DatabaseViewConfig[] {
  return [
    {
      id: makeDbId('lview'),
      name: 'Table',
      type: 'table',
      filterCombinator: 'and',
      filters: [],
      sorts: [],
      groupByPropertyId: null,
      visiblePropertyIds: properties.map((p) => p.id),
    },
  ];
}

const LinkedDatabaseNodeView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  deleteNode,
  editor,
  selected,
}) => {
  const { treeNodes, isPrintMode, onNavigatePage } = useWorkspaceContext();
  const registry = useDatabaseRegistry(treeNodes);
  const [search, setSearch] = useState('');

  const sourcePageId = String(node.attrs.sourcePageId || '');
  const sourceEntry = sourcePageId ? registry.get(sourcePageId) : undefined;

  const databaseNodes = useMemo(
    () =>
      treeNodes.filter((n) => !n.isTrashed && n.pageType === 'database'),
    [treeNodes]
  );

  const filteredCandidates = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return databaseNodes;
    return databaseNodes.filter((n) =>
      (n.title || 'Untitled Database').toLowerCase().includes(q)
    );
  }, [databaseNodes, search]);

  const localViews: DatabaseViewConfig[] = useMemo(() => {
    if (!sourceEntry) return [];
    const rawViews = Array.isArray(node.attrs.views)
      ? (node.attrs.views as DatabaseViewConfig[])
      : [];
    if (rawViews.length > 0) return rawViews;
    return createInitialLinkedViews(sourceEntry.database.properties);
  }, [node.attrs.views, sourceEntry]);

  const activeViewId = useMemo(() => {
    const attrActive = String(node.attrs.activeViewId || '');
    if (localViews.some((v) => v.id === attrActive)) return attrActive;
    return localViews[0]?.id ?? '';
  }, [localViews, node.attrs.activeViewId]);

  const handleSelectSource = (targetId: string) => {
    const entry = registry.get(targetId);
    const initialViews = createInitialLinkedViews(
      entry?.database.properties ?? []
    );
    updateAttributes({
      sourcePageId: targetId,
      views: initialViews,
      activeViewId: initialViews[0].id,
    });
  };

  if (!sourcePageId || !sourceEntry) {
    if (isPrintMode) return null;
    return (
      <NodeViewWrapper
        data-linked-db-picker="true"
        className="noteforge-linked-db my-3 select-none"
      >
        <div
          contentEditable={false}
          className="rounded-xl border border-dashed border-borderStrong bg-elevated/50 p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-textPrimary">
              <Database className="w-4 h-4 text-accent" />
              <span>Select a database to link</span>
            </div>
            {editor.isEditable && (
              <button
                type="button"
                onClick={() => deleteNode()}
                title="Remove linked database block"
                className="p-1 rounded text-textMuted hover:text-[var(--notion-text-red)] hover:bg-hover transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {databaseNodes.length === 0 ? (
            <div className="text-xs text-textMuted py-2">
              No databases in this workspace yet. Create a database first from
              the sidebar or <code className="font-mono">/database</code>.
            </div>
          ) : (
            <>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search databases..."
                className="w-full px-2.5 py-1.5 rounded-lg bg-canvas border border-borderSubtle text-xs text-textPrimary placeholder:text-textMuted focus:outline-none focus:border-accent"
              />
              <div className="max-h-44 overflow-y-auto space-y-1">
                {filteredCandidates.map((dbNode) => (
                  <button
                    key={dbNode.id}
                    type="button"
                    onClick={() => handleSelectSource(dbNode.id)}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg hover:bg-hover text-left text-xs text-textPrimary transition"
                  >
                    <span className="font-medium truncate">
                      {dbNode.title || 'Untitled Database'}
                    </span>
                    <span className="text-[10px] text-textMuted">Link</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </NodeViewWrapper>
    );
  }

  const effectiveDatabase: DatabaseData = {
    properties: sourceEntry.database.properties,
    rows: sourceEntry.database.rows,
    views: localViews,
    activeViewId,
  };

  const handleLinkedChange = (next: DatabaseData) => {
    // 1. Independent local view state (view type, filters, sorts, groupBy, visible columns)
    if (
      next.views !== effectiveDatabase.views ||
      next.activeViewId !== effectiveDatabase.activeViewId
    ) {
      updateAttributes({
        views: next.views,
        activeViewId: next.activeViewId,
      });
    }

    // 2. Shared source database state (rows & schema properties)
    if (
      next.rows !== sourceEntry.database.rows ||
      next.properties !== sourceEntry.database.properties
    ) {
      const updatedSource: DatabaseData = {
        ...sourceEntry.database,
        properties: next.properties,
        rows: next.rows,
      };
      void databaseStore.persistDatabase(sourcePageId, updatedSource, {
        title: sourceEntry.title,
        icon: sourceEntry.icon,
      });
    }
  };

  const handleOpenRowFull = async (
    row: DatabaseRow,
    props: DatabasePropertySchema[]
  ) => {
    if (
      row.pageId &&
      treeNodes.some((n) => n.id === row.pageId && !n.isTrashed)
    ) {
      onNavigatePage(row.pageId);
      return;
    }
    const rowTitle = getRowTitle(row, props);
    const { page } = await storage.createPage({
      parentId: sourcePageId,
      title: rowTitle,
      content: row.bodyContent ?? {
        type: 'doc',
        content: [{ type: 'paragraph' }],
      },
    });
    const updatedSource: DatabaseData = {
      ...sourceEntry.database,
      rows: sourceEntry.database.rows.map((r) =>
        r.id === row.id ? { ...r, pageId: page.id } : r
      ),
    };
    await databaseStore.persistDatabase(sourcePageId, updatedSource);
    onNavigatePage(page.id);
  };

  return (
    <NodeViewWrapper
      data-linked-db="true"
      data-source-db={sourcePageId}
      className="noteforge-linked-db my-4"
    >
      <div
        contentEditable={false}
        className={`rounded-xl border bg-elevated/20 p-3.5 space-y-2 transition ${
          selected && !isPrintMode
            ? 'border-accent ring-1 ring-accent/30'
            : 'border-borderSubtle'
        }`}
      >
        {/* Linked Header */}
        <div className="flex items-center justify-between gap-2 select-none">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => onNavigatePage(sourcePageId)}
              title="Open source database"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-textPrimary hover:text-accent transition truncate"
            >
              <Database className="w-3.5 h-3.5 text-accent shrink-0" />
              <span className="truncate">
                {sourceEntry.title || 'Untitled Database'}
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 text-textMuted shrink-0" />
            </button>
            <span className="px-1.5 py-0.5 rounded bg-hover text-[10px] font-medium text-textMuted shrink-0">
              Linked view
            </span>
          </div>

          {!isPrintMode && editor.isEditable && (
            <div className="no-print flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => updateAttributes({ sourcePageId: '' })}
                title="Change linked database"
                className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] text-textMuted hover:text-textPrimary hover:bg-hover transition"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Source</span>
              </button>
              <button
                type="button"
                onClick={() => deleteNode()}
                title="Remove linked view"
                className="p-1 rounded text-textMuted hover:text-[var(--notion-text-red)] hover:bg-hover transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Embedded Independent Workspace View */}
        <DatabaseWorkspaceView
          pageId={sourcePageId}
          pageTitle={sourceEntry.title}
          pageIcon={sourceEntry.icon}
          database={effectiveDatabase}
          treeNodes={treeNodes}
          readOnly={!editor.isEditable || isPrintMode}
          compactEmbed
          onChangeDatabase={handleLinkedChange}
          onOpenRowAsFullPage={(row, props) => {
            void handleOpenRowFull(row, props);
          }}
        />
      </div>
    </NodeViewWrapper>
  );
};

export const LinkedDatabaseBlock = Node.create({
  name: 'linkedDatabase',
  group: 'block',
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      sourcePageId: { default: '' },
      views: { default: null },
      activeViewId: { default: '' },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-linked-db]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-linked-db': 'true' }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(LinkedDatabaseNodeView);
  },
});
