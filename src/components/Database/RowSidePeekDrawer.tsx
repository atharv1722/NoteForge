import React, { useEffect } from 'react';
import { Maximize2, Trash2, X } from 'lucide-react';
import type {
  DatabaseCellValue,
  DatabasePropertySchema,
  DatabaseRow,
  NotionColorId,
  ProseMirrorNode,
  TreeNodeMeta,
} from '../../../shared/types';
import { getTitleProperty } from '../../database/databaseHelpers';
import { NoteEditor } from '../Editor/NoteEditor';
import {
  DatabaseCellEditor,
  type DatabaseEvalContext,
} from './DatabaseCellEditor';

export const RowSidePeekDrawer: React.FC<{
  row: DatabaseRow | null;
  properties: DatabasePropertySchema[];
  treeNodes: TreeNodeMeta[];
  evalContext?: DatabaseEvalContext;
  readOnly?: boolean;
  onUpdateCell: (rowId: string, propertyId: string, value: DatabaseCellValue) => void;
  onAddPropertyOption: (propertyId: string, label: string, color: NotionColorId) => void;
  onUpdateBody: (rowId: string, content: ProseMirrorNode) => void;
  onOpenAsFullPage: (row: DatabaseRow) => void;
  onDeleteRow: (rowId: string) => void;
  onClose: () => void;
}> = ({
  row,
  properties,
  treeNodes,
  evalContext,
  readOnly = false,
  onUpdateCell,
  onAddPropertyOption,
  onUpdateBody,
  onOpenAsFullPage,
  onDeleteRow,
  onClose,
}) => {
  useEffect(() => {
    if (!row) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [row, onClose]);

  if (!row) return null;

  const titleProp = getTitleProperty(properties);
  const titleVal = String(row.values[titleProp.id] ?? '');
  const otherProps = properties.filter((p) => p.id !== titleProp.id);

  return (
    <aside className="no-print nf-drawer-in fixed inset-y-0 right-0 z-40 w-full max-w-[560px] bg-canvas border-l border-borderSubtle shadow-2xl flex flex-col">
      {/* Header Bar */}
      <div className="h-11 px-3.5 border-b border-borderSubtle flex items-center justify-between shrink-0 select-none">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onClose}
            title="Close side peek (Esc)"
            className="p-1.5 rounded-md text-textSecondary hover:text-textPrimary hover:bg-hover transition"
          >
            <X className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onOpenAsFullPage(row)}
            title="Open as full page"
            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs text-textSecondary hover:text-textPrimary hover:bg-hover transition"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Open as full page</span>
          </button>
        </div>

        {!readOnly && (
          <button
            type="button"
            onClick={() => {
              onDeleteRow(row.id);
              onClose();
            }}
            title="Delete row"
            className="p-1.5 rounded-md text-textMuted hover:text-[var(--notion-text-red)] hover:bg-hover transition"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Scrollable Body: Title + Properties Table + Full TipTap Editor */}
      <div className="flex-1 overflow-y-auto px-8 py-6 space-y-6">
        <input
          type="text"
          value={titleVal}
          readOnly={readOnly}
          onChange={(e) => onUpdateCell(row.id, titleProp.id, e.target.value)}
          placeholder="Untitled"
          className="w-full bg-transparent text-2xl font-bold tracking-tight text-textPrimary placeholder:text-textMuted/45 focus:outline-none"
        />

        {/* Properties Grid */}
        <div className="space-y-1.5 border-b border-borderSubtle pb-5">
          {otherProps.map((prop) => (
            <div
              key={prop.id}
              className="grid grid-cols-[130px_1fr] items-center gap-2 py-1 rounded hover:bg-hover/30 px-1.5"
            >
              <span className="text-xs text-textSecondary truncate">
                {prop.name}
              </span>
              <div className="min-w-0">
                <DatabaseCellEditor
                  property={prop}
                  value={row.values[prop.id] ?? null}
                  row={row}
                  evalContext={evalContext}
                  onChange={(val) => {
                    if (!readOnly) onUpdateCell(row.id, prop.id, val);
                  }}
                  onAddOption={(label, color) =>
                    onAddPropertyOption(prop.id, label, color)
                  }
                />
              </div>
            </div>
          ))}
        </div>

        {/* Full TipTap Page Body for this Row */}
        <div className="min-h-[240px]">
          <NoteEditor
            key={`sidepeek:${row.id}`}
            pageId={`row_${row.id}`}
            initialContent={
              row.bodyContent ?? {
                type: 'doc',
                content: [{ type: 'paragraph' }],
              }
            }
            treeNodes={treeNodes}
            readOnly={readOnly}
            onContentChange={(nextDoc) => {
              if (!readOnly) onUpdateBody(row.id, nextDoc);
            }}
          />
        </div>
      </div>
    </aside>
  );
};
