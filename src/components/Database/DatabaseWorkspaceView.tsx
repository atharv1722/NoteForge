import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Calendar as CalendarIcon,
  CalendarRange,
  ClipboardList,
  Columns2,
  Kanban,
  LayoutGrid,
  List as ListIcon,
  PanelRightOpen,
  Plus,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import type {
  DatabaseCellValue,
  DatabaseData,
  DatabasePropertySchema,
  DatabasePropertyType,
  DatabaseRow,
  DatabaseViewConfig,
  DatabaseViewType,
  NotionColorId,
  ProseMirrorNode,
  RollupAggregation,
  TreeNodeMeta,
} from '../../../shared/types';
import {
  applyViewFiltersAndSorts,
  createEmptyRow,
  getRowTitle,
  getTitleProperty,
  groupRowsByProperty,
  makeDbId,
  OPTION_COLORS,
  PROPERTY_TYPE_LABELS,
} from '../../database/databaseHelpers';
import {
  databaseStore,
  useDatabaseRegistry,
} from '../../database/databaseStore';
import {
  applyRelationCellChange,
  computeRollupValue,
  ensureTwoWayReciprocalProperty,
  resolveTargetDatabase,
  ROLLUP_AGGREGATION_LABELS,
} from '../../database/relationRollupEngine';
import {
  evaluateRowFormula,
  formulaResultToCellValue,
} from '../../database/formulaEngine';
import {
  createPropertyWithDefaults,
  DatabaseCellEditor,
  DatabaseCellReadView,
  OptionPill,
  type DatabaseEvalContext,
} from './DatabaseCellEditor';
import { DatabaseToolbar } from './DatabaseToolbar';
import { RowSidePeekDrawer } from './RowSidePeekDrawer';
import { CalendarView } from './views/CalendarView';
import { TimelineView } from './views/TimelineView';
import { ChartView } from './views/ChartView';
import { FormView } from './views/FormView';

const VIEW_TYPE_META: Record<
  DatabaseViewType,
  { label: string; Icon: React.FC<{ className?: string }> }
> = {
  table: { label: 'Table', Icon: Table2 },
  board: { label: 'Board', Icon: Kanban },
  list: { label: 'List', Icon: ListIcon },
  gallery: { label: 'Gallery', Icon: LayoutGrid },
  calendar: { label: 'Calendar', Icon: CalendarIcon },
  timeline: { label: 'Timeline', Icon: CalendarRange },
  chart: { label: 'Chart', Icon: BarChart3 },
  form: { label: 'Form', Icon: ClipboardList },
};

export const DatabaseWorkspaceView: React.FC<{
  pageId?: string;
  pageTitle?: string;
  pageIcon?: string;
  database: DatabaseData;
  treeNodes: TreeNodeMeta[];
  readOnly?: boolean;
  compactEmbed?: boolean;
  onChangeDatabase: (next: DatabaseData) => void;
  onOpenRowAsFullPage: (row: DatabaseRow, properties: DatabasePropertySchema[]) => void;
}> = ({
  pageId,
  pageTitle,
  pageIcon,
  database,
  treeNodes,
  readOnly = false,
  compactEmbed = false,
  onChangeDatabase,
  onOpenRowAsFullPage,
}) => {
  const registry = useDatabaseRegistry(
    treeNodes,
    pageId,
    pageTitle,
    pageIcon,
    database
  );
  const evalContext: DatabaseEvalContext = useMemo(
    () => ({
      currentPageId: pageId,
      currentDb: database,
      registry,
    }),
    [pageId, database, registry]
  );

  const availableDatabases = useMemo(() => {
    const dbNodes = treeNodes.filter(
      (n) => !n.isTrashed && n.pageType === 'database'
    );
    return dbNodes.map((n) => ({
      id: n.id,
      title: n.title?.trim() || 'Untitled Database',
    }));
  }, [treeNodes]);
  const [sidePeekRowId, setSidePeekRowId] = useState<string | null>(null);
  const [addViewOpen, setAddViewOpen] = useState(false);
  const [renamingViewId, setRenamingViewId] = useState<string | null>(null);
  const [viewNameDraft, setViewNameDraft] = useState('');
  const [addPropOpen, setAddPropOpen] = useState(false);
  const [newPropName, setNewPropName] = useState('');
  const [newPropType, setNewPropType] = useState<DatabasePropertyType>('text');
  const [editingPropId, setEditingPropId] = useState<string | null>(null);
  const [draggingRowId, setDraggingRowId] = useState<string | null>(null);
  const [dragOverGroupKey, setDragOverGroupKey] = useState<string | null>(null);
  const viewTrackRef = useRef<HTMLDivElement>(null);
  const viewTabRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const [viewPill, setViewPill] = useState<{ left: number; width: number } | null>(null);

  const activeView: DatabaseViewConfig =
    database.views.find((v) => v.id === database.activeViewId) ??
    database.views[0];

  useLayoutEffect(() => {
    const updateViewPill = () => {
      const track = viewTrackRef.current;
      const el = viewTabRefs.current.get(activeView.id);
      if (!track || !el) return;
      const tr = track.getBoundingClientRect();
      const er = el.getBoundingClientRect();
      setViewPill({ left: er.left - tr.left, width: er.width });
    };
    updateViewPill();
    window.addEventListener('resize', updateViewPill);
    return () => window.removeEventListener('resize', updateViewPill);
  }, [activeView.id, database.views]);

  const titleProp = useMemo(
    () => getTitleProperty(database.properties),
    [database.properties]
  );

  const visibleProps = useMemo(() => {
    const visibleSet = new Set(activeView.visiblePropertyIds);
    const list = database.properties.filter(
      (p) => p.id === titleProp.id || visibleSet.has(p.id)
    );
    return list.length > 0 ? list : database.properties;
  }, [database.properties, activeView.visiblePropertyIds, titleProp.id]);

  const resolveCellValue = useMemo(() => {
    return (row: DatabaseRow, prop: DatabasePropertySchema): DatabaseCellValue => {
      if (prop.type === 'formula') {
        return formulaResultToCellValue(
          evaluateRowFormula({
            row,
            formulaProp: prop,
            currentPageId: pageId,
            currentDb: database,
            registry,
          })
        );
      }
      if (prop.type === 'rollup') {
        return computeRollupValue({
          row,
          rollupProp: prop,
          currentPageId: pageId,
          currentDb: database,
          registry,
        });
      }
      if (prop.type === 'relation') {
        const ids = Array.isArray(row.values[prop.id])
          ? (row.values[prop.id] as string[])
          : [];
        const targetDb = resolveTargetDatabase(
          prop.relationConfig?.targetPageId,
          pageId,
          database,
          registry
        );
        if (!targetDb) return ids;
        return ids.map((id) => {
          const r = targetDb.rows.find((tr) => tr.id === id);
          return r ? getRowTitle(r, targetDb.properties) : id;
        });
      }
      return row.values[prop.id] ?? null;
    };
  }, [pageId, database, registry]);

  const processedRows = useMemo(
    () =>
      applyViewFiltersAndSorts(
        database.rows,
        database.properties,
        activeView,
        resolveCellValue
      ),
    [database.rows, database.properties, activeView, resolveCellValue]
  );

  const boardGroupProp = useMemo(() => {
    if (activeView.groupByPropertyId) {
      const explicit = database.properties.find(
        (p) => p.id === activeView.groupByPropertyId
      );
      if (explicit) return explicit;
    }
    return (
      database.properties.find((p) => p.type === 'status') ??
      database.properties.find((p) => p.type === 'select') ??
      database.properties[1]
    );
  }, [database.properties, activeView.groupByPropertyId]);

  const groupedRows = useMemo(() => {
    if (activeView.type === 'board') {
      return groupRowsByProperty(processedRows, boardGroupProp);
    }
    if (activeView.groupByPropertyId) {
      const prop = database.properties.find(
        (p) => p.id === activeView.groupByPropertyId
      );
      return groupRowsByProperty(processedRows, prop);
    }
    return [{ key: '__all__', label: 'All', color: 'gray' as NotionColorId, rows: processedRows }];
  }, [activeView, processedRows, boardGroupProp, database.properties]);

  const sidePeekRow =
    database.rows.find((r) => r.id === sidePeekRowId) ?? null;

  const updateActiveView = (patch: Partial<DatabaseViewConfig>) => {
    onChangeDatabase({
      ...database,
      views: database.views.map((v) =>
        v.id === activeView.id ? { ...v, ...patch } : v
      ),
    });
  };

  const handleAddView = (type: DatabaseViewType) => {
    const statusOrSelectId =
      database.properties.find((p) => p.type === 'status' || p.type === 'select')?.id ??
      null;
    const firstDateId =
      database.properties.find((p) => p.type === 'date')?.id ?? null;
    const groupDefault =
      type === 'board' || type === 'chart' ? statusOrSelectId : null;
    const newView: DatabaseViewConfig = {
      id: makeDbId('view'),
      name: VIEW_TYPE_META[type].label,
      type,
      filterCombinator: 'and',
      filters: [],
      sorts: [],
      groupByPropertyId: groupDefault,
      visiblePropertyIds: database.properties.map((p) => p.id),
      datePropertyId: firstDateId,
      timelineZoom: 'week',
      chartType: 'bar',
      chartMetric: 'count',
    };
    onChangeDatabase({
      ...database,
      views: [...database.views, newView],
      activeViewId: newView.id,
    });
    setAddViewOpen(false);
  };

  const handleDeleteView = (viewId: string) => {
    if (database.views.length <= 1) return;
    const remaining = database.views.filter((v) => v.id !== viewId);
    onChangeDatabase({
      ...database,
      views: remaining,
      activeViewId:
        database.activeViewId === viewId ? remaining[0].id : database.activeViewId,
    });
  };

  const handleAddRow = (overrides: Record<string, DatabaseCellValue> = {}) => {
    const row = createEmptyRow(database.properties, overrides);
    onChangeDatabase({
      ...database,
      rows: [...database.rows, row],
    });
  };

  const handleUpdateCell = (
    rowId: string,
    propertyId: string,
    value: DatabaseCellValue
  ) => {
    const prop = database.properties.find((p) => p.id === propertyId);
    if (prop?.type === 'relation') {
      const nextIds = Array.isArray(value) ? value : [];
      const targetDb = resolveTargetDatabase(
        prop.relationConfig?.targetPageId,
        pageId,
        database,
        registry
      );
      const { updatedSourceDb, updatedTargetPageId, updatedTargetDb } =
        applyRelationCellChange({
          sourcePageId: pageId ?? '',
          sourceDb: database,
          rowId,
          relationProp: prop,
          nextLinkedRowIds: nextIds,
          targetDb,
        });
      onChangeDatabase(updatedSourceDb);
      if (updatedTargetPageId && updatedTargetDb) {
        void databaseStore.persistDatabase(updatedTargetPageId, updatedTargetDb);
      }
      return;
    }

    const now = new Date().toISOString();
    onChangeDatabase({
      ...database,
      rows: database.rows.map((r) =>
        r.id === rowId
          ? { ...r, values: { ...r.values, [propertyId]: value }, updatedAt: now }
          : r
      ),
    });
  };

  const handleUpdateBody = (rowId: string, bodyContent: ProseMirrorNode) => {
    const now = new Date().toISOString();
    onChangeDatabase({
      ...database,
      rows: database.rows.map((r) =>
        r.id === rowId ? { ...r, bodyContent, updatedAt: now } : r
      ),
    });
  };

  const handleDeleteRow = (rowId: string) => {
    onChangeDatabase({
      ...database,
      rows: database.rows.filter((r) => r.id !== rowId),
    });
  };

  const handleAddPropertyOption = (
    propertyId: string,
    label: string,
    color: NotionColorId
  ) => {
    onChangeDatabase({
      ...database,
      properties: database.properties.map((p) =>
        p.id === propertyId
          ? {
              ...p,
              options: [
                ...(p.options ?? []),
                { id: makeDbId('opt'), label, color },
              ],
            }
          : p
      ),
    });
  };

  const handleAddProperty = (e: React.FormEvent) => {
    e.preventDefault();
    const firstRel = database.properties.find((p) => p.type === 'relation');
    const defaultTargetDbId =
      availableDatabases.find((d) => d.id !== pageId)?.id ??
      availableDatabases[0]?.id ??
      pageId ??
      '';
    const firstRelTargetDb = firstRel
      ? resolveTargetDatabase(
          firstRel.relationConfig?.targetPageId,
          pageId,
          database,
          registry
        )
      : null;

    const prop = createPropertyWithDefaults(
      newPropName || PROPERTY_TYPE_LABELS[newPropType],
      newPropType,
      {
        targetPageId: defaultTargetDbId,
        relationPropertyId: firstRel?.id ?? '',
        targetPropertyId: firstRelTargetDb?.properties[0]?.id ?? '',
      }
    );
    onChangeDatabase({
      ...database,
      properties: [...database.properties, prop],
      views: database.views.map((v) => ({
        ...v,
        visiblePropertyIds: [...v.visiblePropertyIds, prop.id],
      })),
    });
    setNewPropName('');
    setNewPropType('text');
    setAddPropOpen(false);
    if (
      prop.type === 'relation' ||
      prop.type === 'rollup' ||
      prop.type === 'formula'
    ) {
      setEditingPropId(prop.id);
    }
  };

  const handleConfigureRelation = (
    prop: DatabasePropertySchema,
    nextTargetPageId: string,
    nextTwoWay: boolean,
    nextRecipName?: string
  ) => {
    if (!nextTwoWay || !nextTargetPageId || !pageId) {
      handleUpdateProperty(prop.id, {
        relationConfig: {
          targetPageId: nextTargetPageId,
          twoWay: false,
          reciprocalPropertyId: null,
          reciprocalPropertyName: nextRecipName,
        },
      });
      return;
    }

    const targetDb = resolveTargetDatabase(
      nextTargetPageId,
      pageId,
      database,
      registry
    );
    if (!targetDb) {
      handleUpdateProperty(prop.id, {
        relationConfig: {
          targetPageId: nextTargetPageId,
          twoWay: true,
          reciprocalPropertyId: prop.relationConfig?.reciprocalPropertyId ?? null,
          reciprocalPropertyName: nextRecipName,
        },
      });
      return;
    }

    const { updatedSourceDb, updatedTargetDb } = ensureTwoWayReciprocalProperty({
      sourcePageId: pageId,
      sourceTitle: pageTitle || 'Items',
      sourceDb: database,
      relationPropertyId: prop.id,
      targetPageId: nextTargetPageId,
      targetDb,
      desiredReciprocalName: nextRecipName,
    });
    onChangeDatabase(updatedSourceDb);
    if (nextTargetPageId !== pageId) {
      void databaseStore.persistDatabase(nextTargetPageId, updatedTargetDb);
    }
  };

  const handleUpdateProperty = (
    propId: string,
    patch: Partial<DatabasePropertySchema>
  ) => {
    onChangeDatabase({
      ...database,
      properties: database.properties.map((p) =>
        p.id === propId ? { ...p, ...patch } : p
      ),
    });
  };

  const handleReorderProperty = (propId: string, dir: -1 | 1) => {
    const idx = database.properties.findIndex((p) => p.id === propId);
    const target = idx + dir;
    if (idx <= 0 || target <= 0 || target >= database.properties.length) return;
    const next = [...database.properties];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    onChangeDatabase({ ...database, properties: next });
  };

  const handleDeleteProperty = (propId: string) => {
    if (propId === titleProp.id) return;
    onChangeDatabase({
      ...database,
      properties: database.properties.filter((p) => p.id !== propId),
      views: database.views.map((v) => ({
        ...v,
        visiblePropertyIds: v.visiblePropertyIds.filter((id) => id !== propId),
        filters: v.filters.filter((f) => f.propertyId !== propId),
        sorts: v.sorts.filter((s) => s.propertyId !== propId),
        groupByPropertyId:
          v.groupByPropertyId === propId ? null : v.groupByPropertyId,
      })),
    });
    setEditingPropId(null);
  };

  const startResizeColumn = (prop: DatabasePropertySchema, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startWidth = prop.width ?? 150;
    const onMove = (ev: MouseEvent) => {
      const nextWidth = Math.max(80, Math.min(480, startWidth + (ev.clientX - startX)));
      handleUpdateProperty(prop.id, { width: Math.round(nextWidth) });
    };
    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  };

  return (
    <div className={compactEmbed ? 'space-y-2.5 pb-2' : 'space-y-3 pb-16'}>
      {/* View Switcher Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-borderSubtle pb-1.5 select-none">
        <div ref={viewTrackRef} className="relative flex items-center gap-1 flex-wrap">
          {viewPill && (
            <div
              aria-hidden="true"
              style={{
                width: `${viewPill.width}px`,
                transform: `translateX(${viewPill.left}px)`,
              }}
              className="nf-sliding-pill pointer-events-none absolute top-0 bottom-0 rounded-md bg-hover z-0"
            />
          )}
          {database.views.map((view) => {
            const IconComp = VIEW_TYPE_META[view.type].Icon;
            const isActive = view.id === activeView.id;
            const isRenaming = renamingViewId === view.id;
            return (
              <div
                key={view.id}
                ref={(el) => {
                  if (el) viewTabRefs.current.set(view.id, el);
                  else viewTabRefs.current.delete(view.id);
                }}
                onClick={() =>
                  onChangeDatabase({ ...database, activeViewId: view.id })
                }
                onDoubleClick={() => {
                  if (readOnly) return;
                  setViewNameDraft(view.name);
                  setRenamingViewId(view.id);
                }}
                className={`group/vtab relative z-10 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs cursor-pointer transition-colors duration-150 ${
                  isActive
                    ? 'text-textPrimary font-medium'
                    : 'text-textSecondary hover:text-textPrimary hover:bg-hover/60'
                }`}
              >
                <IconComp className="w-3.5 h-3.5 text-textMuted" />
                {isRenaming ? (
                  <input
                    type="text"
                    value={viewNameDraft}
                    autoFocus
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => setViewNameDraft(e.target.value)}
                    onBlur={() => {
                      const clean = viewNameDraft.trim() || view.name;
                      onChangeDatabase({
                        ...database,
                        views: database.views.map((v) =>
                          v.id === view.id ? { ...v, name: clean } : v
                        ),
                      });
                      setRenamingViewId(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                      if (e.key === 'Escape') setRenamingViewId(null);
                    }}
                    className="w-20 px-1 py-0 rounded bg-canvas border border-accent text-xs text-textPrimary focus:outline-none"
                  />
                ) : (
                  <span>{view.name}</span>
                )}
                {!readOnly && database.views.length > 1 && !isRenaming && (
                  <button
                    type="button"
                    title="Delete view"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteView(view.id);
                    }}
                    className="opacity-0 group-hover/vtab:opacity-100 p-0.5 rounded hover:bg-active text-textMuted hover:text-[var(--notion-text-red)]"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            );
          })}

          {!readOnly && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setAddViewOpen((prev) => !prev)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-textMuted hover:text-textPrimary hover:bg-hover transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add view</span>
              </button>

              {addViewOpen && (
                <div className="absolute left-0 top-full mt-1 z-40 w-44 rounded-lg notion-popover p-1 text-xs">
                  {(
                    [
                      'table',
                      'board',
                      'list',
                      'gallery',
                      'calendar',
                      'timeline',
                      'chart',
                      'form',
                    ] as DatabaseViewType[]
                  ).map((vt) => {
                      const IconComp = VIEW_TYPE_META[vt].Icon;
                      return (
                        <button
                          key={vt}
                          type="button"
                          onClick={() => handleAddView(vt)}
                          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md hover:bg-hover text-left transition"
                        >
                          <IconComp className="w-3.5 h-3.5 text-textMuted" />
                          <span>{VIEW_TYPE_META[vt].label}</span>
                        </button>
                      );
                    }
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Filter / Sort / Group / Properties Toolbar */}
      {activeView.type !== 'form' && (
        <DatabaseToolbar
          properties={database.properties}
          view={activeView}
          onUpdateView={updateActiveView}
          onAddRow={() => handleAddRow()}
        />
      )}

      {/* ================= 1. TABLE VIEW ================= */}
      {activeView.type === 'table' && (
        <div className="space-y-4">
          {groupedRows.map((group) => (
            <div key={group.key} className="space-y-1.5">
              {activeView.groupByPropertyId && (
                <div className="flex items-center gap-2 pt-1">
                  <OptionPill label={group.label} color={group.color} />
                  <span className="text-[11px] text-textMuted">
                    {group.rows.length}
                  </span>
                </div>
              )}

              <div className="overflow-x-auto rounded-lg border border-borderSubtle">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-[var(--table-header-bg)] border-b border-borderSubtle">
                      {visibleProps.map((prop) => (
                        <th
                          key={prop.id}
                          style={{ width: prop.width ?? 150, minWidth: 90 }}
                          className="relative text-left font-medium text-textSecondary px-2.5 py-2 border-r border-borderSubtle select-none"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setEditingPropId((curr) =>
                                curr === prop.id ? null : prop.id
                              )
                            }
                            className="w-full text-left truncate hover:text-textPrimary transition"
                          >
                            {prop.name}
                          </button>

                          {/* Column Edit Popover */}
                          {editingPropId === prop.id && !readOnly && (
                            <div className="absolute left-0 top-full mt-1 z-40 w-52 rounded-lg notion-popover p-2.5 space-y-2 text-xs text-textPrimary">
                              <input
                                type="text"
                                value={prop.name}
                                onChange={(e) =>
                                  handleUpdateProperty(prop.id, {
                                    name: e.target.value,
                                  })
                                }
                                className="w-full px-2 py-1 rounded bg-canvas border border-borderSubtle text-xs focus:outline-none focus:border-accent"
                              />
                              {prop.id !== titleProp.id && (
                                <>
                                  <select
                                    aria-label="Property type"
                                    value={prop.type}
                                    onChange={(e) =>
                                      handleUpdateProperty(prop.id, {
                                        type: e.target.value as DatabasePropertyType,
                                      })
                                    }
                                    className="w-full px-2 py-1 rounded bg-canvas border border-borderSubtle text-xs"
                                  >
                                    {(
                                      Object.keys(
                                        PROPERTY_TYPE_LABELS
                                      ) as DatabasePropertyType[]
                                    )
                                      .filter((t) => t !== 'title')
                                      .map((t) => (
                                        <option key={t} value={t}>
                                          {PROPERTY_TYPE_LABELS[t]}
                                        </option>
                                      ))}
                                  </select>

                                  {/* Formula Config */}
                                  {prop.type === 'formula' && (
                                    <div className="space-y-1.5 pt-1.5 border-t border-borderSubtle">
                                      <label className="block text-[10px] font-medium text-textSecondary">
                                        Formula expression
                                      </label>
                                      <textarea
                                        aria-label="Formula expression"
                                        rows={3}
                                        spellCheck={false}
                                        value={prop.formulaExpression ?? ''}
                                        onChange={(e) =>
                                          handleUpdateProperty(prop.id, {
                                            formulaExpression: e.target.value,
                                          })
                                        }
                                        placeholder='if(prop("Score") >= 90, "A", "B")'
                                        className="w-full px-2 py-1.5 rounded bg-canvas border border-borderSubtle font-mono text-[11px] text-textPrimary focus:outline-none focus:border-accent resize-y"
                                      />
                                      <div className="text-[10px] text-textMuted leading-snug">
                                        Supports <code className="font-mono">prop("Name")</code>,{' '}
                                        <code className="font-mono">if(c, a, b)</code>,{' '}
                                        <code className="font-mono">concat</code>,{' '}
                                        <code className="font-mono">round</code>,{' '}
                                        <code className="font-mono">dateBetween</code>,{' '}
                                        <code className="font-mono">empty</code>
                                      </div>
                                    </div>
                                  )}

                                  {/* Relation Config */}
                                  {prop.type === 'relation' && (
                                    <div className="space-y-1.5 pt-1.5 border-t border-borderSubtle">
                                      <label className="block text-[10px] font-medium text-textSecondary">
                                        Target database
                                      </label>
                                      <select
                                        aria-label="Relation target database"
                                        value={
                                          prop.relationConfig?.targetPageId ?? ''
                                        }
                                        onChange={(e) =>
                                          handleConfigureRelation(
                                            prop,
                                            e.target.value,
                                            Boolean(prop.relationConfig?.twoWay),
                                            prop.relationConfig?.reciprocalPropertyName
                                          )
                                        }
                                        className="w-full px-2 py-1 rounded bg-canvas border border-borderSubtle text-xs"
                                      >
                                        <option value="">Select database...</option>
                                        {availableDatabases.map((dbItem) => (
                                          <option key={dbItem.id} value={dbItem.id}>
                                            {dbItem.title}
                                            {dbItem.id === pageId ? ' (this DB)' : ''}
                                          </option>
                                        ))}
                                      </select>

                                      <label className="flex items-center gap-1.5 text-[11px] text-textPrimary cursor-pointer pt-0.5">
                                        <input
                                          type="checkbox"
                                          checked={Boolean(
                                            prop.relationConfig?.twoWay
                                          )}
                                          onChange={(e) =>
                                            handleConfigureRelation(
                                              prop,
                                              prop.relationConfig?.targetPageId ?? '',
                                              e.target.checked,
                                              prop.relationConfig?.reciprocalPropertyName
                                            )
                                          }
                                          className="rounded accent-[#2383E2]"
                                        />
                                        <span>Two-way relation</span>
                                      </label>
                                    </div>
                                  )}

                                  {/* Rollup Config */}
                                  {prop.type === 'rollup' && (() => {
                                    const relProps = database.properties.filter(
                                      (p) => p.type === 'relation'
                                    );
                                    const selectedRel = relProps.find(
                                      (p) =>
                                        p.id ===
                                        prop.rollupConfig?.relationPropertyId
                                    );
                                    const relTargetDb = selectedRel
                                      ? resolveTargetDatabase(
                                          selectedRel.relationConfig?.targetPageId,
                                          pageId,
                                          database,
                                          registry
                                        )
                                      : null;
                                    const targetProps = relTargetDb?.properties ?? [];

                                    return (
                                      <div className="space-y-1.5 pt-1.5 border-t border-borderSubtle">
                                        <label className="block text-[10px] font-medium text-textSecondary">
                                          Relation
                                        </label>
                                        <select
                                          aria-label="Rollup relation property"
                                          value={
                                            prop.rollupConfig?.relationPropertyId ??
                                            ''
                                          }
                                          onChange={(e) => {
                                            const nextRel = relProps.find(
                                              (r) => r.id === e.target.value
                                            );
                                            const nextTargetDb = nextRel
                                              ? resolveTargetDatabase(
                                                  nextRel.relationConfig
                                                    ?.targetPageId,
                                                  pageId,
                                                  database,
                                                  registry
                                                )
                                              : null;
                                            handleUpdateProperty(prop.id, {
                                              rollupConfig: {
                                                relationPropertyId: e.target.value,
                                                targetPropertyId:
                                                  nextTargetDb?.properties[0]?.id ??
                                                  '',
                                                aggregation:
                                                  prop.rollupConfig?.aggregation ??
                                                  'count',
                                              },
                                            });
                                          }}
                                          className="w-full px-2 py-1 rounded bg-canvas border border-borderSubtle text-xs"
                                        >
                                          <option value="">Select relation...</option>
                                          {relProps.map((rp) => (
                                            <option key={rp.id} value={rp.id}>
                                              {rp.name}
                                            </option>
                                          ))}
                                        </select>

                                        <label className="block text-[10px] font-medium text-textSecondary">
                                          Property
                                        </label>
                                        <select
                                          aria-label="Rollup target property"
                                          value={
                                            prop.rollupConfig?.targetPropertyId ?? ''
                                          }
                                          onChange={(e) =>
                                            handleUpdateProperty(prop.id, {
                                              rollupConfig: {
                                                relationPropertyId:
                                                  prop.rollupConfig
                                                    ?.relationPropertyId ?? '',
                                                targetPropertyId: e.target.value,
                                                aggregation:
                                                  prop.rollupConfig?.aggregation ??
                                                  'count',
                                              },
                                            })
                                          }
                                          className="w-full px-2 py-1 rounded bg-canvas border border-borderSubtle text-xs"
                                        >
                                          {targetProps.map((tp) => (
                                            <option key={tp.id} value={tp.id}>
                                              {tp.name}
                                            </option>
                                          ))}
                                        </select>

                                        <label className="block text-[10px] font-medium text-textSecondary">
                                          Calculate
                                        </label>
                                        <select
                                          aria-label="Rollup aggregation"
                                          value={
                                            prop.rollupConfig?.aggregation ?? 'count'
                                          }
                                          onChange={(e) =>
                                            handleUpdateProperty(prop.id, {
                                              rollupConfig: {
                                                relationPropertyId:
                                                  prop.rollupConfig
                                                    ?.relationPropertyId ?? '',
                                                targetPropertyId:
                                                  prop.rollupConfig
                                                    ?.targetPropertyId ?? '',
                                                aggregation: e.target
                                                  .value as RollupAggregation,
                                              },
                                            })
                                          }
                                          className="w-full px-2 py-1 rounded bg-canvas border border-borderSubtle text-xs"
                                        >
                                          {(
                                            Object.keys(
                                              ROLLUP_AGGREGATION_LABELS
                                            ) as RollupAggregation[]
                                          ).map((agg) => (
                                            <option key={agg} value={agg}>
                                              {ROLLUP_AGGREGATION_LABELS[agg]}
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                    );
                                  })()}
                                  <div className="flex items-center justify-between pt-1 border-t border-borderSubtle">
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        title="Move left"
                                        onClick={() =>
                                          handleReorderProperty(prop.id, -1)
                                        }
                                        className="p-1 rounded hover:bg-hover text-textSecondary"
                                      >
                                        <ArrowLeft className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        title="Move right"
                                        onClick={() =>
                                          handleReorderProperty(prop.id, 1)
                                        }
                                        className="p-1 rounded hover:bg-hover text-textSecondary"
                                      >
                                        <ArrowRight className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteProperty(prop.id)}
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[var(--notion-text-red)] hover:bg-hover"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      <span>Delete</span>
                                    </button>
                                  </div>
                                </>
                              )}
                            </div>
                          )}

                          {/* Column Resize Handle */}
                          {!readOnly && (
                            <div
                              onMouseDown={(e) => startResizeColumn(prop, e)}
                              className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-accent/70 transition"
                            />
                          )}
                        </th>
                      ))}

                      {!readOnly && (
                        <th className="w-10 px-1 py-1 text-center relative">
                          <button
                            type="button"
                            title="Add property"
                            onClick={() => setAddPropOpen((prev) => !prev)}
                            className="p-1 rounded hover:bg-hover text-textMuted hover:text-textPrimary"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>

                          {addPropOpen && (
                            <form
                              onSubmit={handleAddProperty}
                              className="absolute right-0 top-full mt-1 z-40 w-52 rounded-lg notion-popover p-2.5 space-y-2 text-left text-xs text-textPrimary"
                            >
                              <div className="font-medium text-[11px] text-textSecondary">
                                New property
                              </div>
                              <input
                                type="text"
                                value={newPropName}
                                autoFocus
                                onChange={(e) => setNewPropName(e.target.value)}
                                placeholder="Property name"
                                className="w-full px-2 py-1 rounded bg-canvas border border-borderSubtle text-xs focus:outline-none focus:border-accent"
                              />
                              <select
                                aria-label="New property type"
                                value={newPropType}
                                onChange={(e) =>
                                  setNewPropType(
                                    e.target.value as DatabasePropertyType
                                  )
                                }
                                className="w-full px-2 py-1 rounded bg-canvas border border-borderSubtle text-xs"
                              >
                                {(
                                  Object.keys(
                                    PROPERTY_TYPE_LABELS
                                  ) as DatabasePropertyType[]
                                )
                                  .filter((t) => t !== 'title')
                                  .map((t) => (
                                    <option key={t} value={t}>
                                      {PROPERTY_TYPE_LABELS[t]}
                                    </option>
                                  ))}
                              </select>
                              <button
                                type="submit"
                                className="w-full py-1 rounded bg-accent text-white font-medium hover:opacity-90"
                              >
                                Add property
                              </button>
                            </form>
                          )}
                        </th>
                      )}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-borderSubtle/70">
                    {group.rows.map((row) => (
                      <tr
                        key={row.id}
                        className="group/dbrow hover:bg-hover/35 transition"
                      >
                        {visibleProps.map((prop) => (
                          <td
                            key={prop.id}
                            className="px-2.5 py-1.5 border-r border-borderSubtle/70 align-middle"
                          >
                            {prop.id === titleProp.id ? (
                              <div className="flex items-center gap-1.5">
                                <div className="flex-1 min-w-0">
                                  <DatabaseCellEditor
                                    property={prop}
                                    value={row.values[prop.id] ?? ''}
                                    compact
                                    onChange={(val) => {
                                      if (!readOnly)
                                        handleUpdateCell(row.id, prop.id, val);
                                    }}
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setSidePeekRowId(row.id)}
                                  title="Open in side peek"
                                  className="opacity-0 group-hover/dbrow:opacity-100 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-elevated border border-borderSubtle text-[10px] font-medium text-textSecondary hover:text-textPrimary transition shrink-0"
                                >
                                  <PanelRightOpen className="w-3 h-3" />
                                  <span>Open</span>
                                </button>
                              </div>
                            ) : (
                              <DatabaseCellEditor
                                property={prop}
                                value={row.values[prop.id] ?? null}
                                row={row}
                                evalContext={evalContext}
                                compact
                                onChange={(val) => {
                                  if (!readOnly)
                                    handleUpdateCell(row.id, prop.id, val);
                                }}
                                onAddOption={(label, color) =>
                                  handleAddPropertyOption(prop.id, label, color)
                                }
                              />
                            )}
                          </td>
                        ))}

                        {!readOnly && (
                          <td className="px-1 py-1 text-center">
                            <button
                              type="button"
                              title="Delete row"
                              onClick={() => handleDeleteRow(row.id)}
                              className="opacity-0 group-hover/dbrow:opacity-100 p-1 rounded text-textMuted hover:text-[var(--notion-text-red)] hover:bg-hover transition"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>

                {!readOnly && (
                  <button
                    type="button"
                    onClick={() =>
                      handleAddRow(
                        activeView.groupByPropertyId && group.key !== '__empty__'
                          ? { [activeView.groupByPropertyId]: group.key }
                          : {}
                      )
                    }
                    className="w-full flex items-center gap-1.5 px-3 py-2 text-xs text-textMuted hover:text-textPrimary hover:bg-hover/40 border-t border-borderSubtle transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ================= 2. BOARD (KANBAN) VIEW ================= */}
      {activeView.type === 'board' && (
        <div className="flex items-start gap-3 overflow-x-auto pb-4">
          {groupedRows.map((col) => {
            const isOver = dragOverGroupKey === col.key;
            return (
              <div
                key={col.key}
                data-board-column={col.label}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverGroupKey(col.key);
                }}
                onDragLeave={() => {
                  if (dragOverGroupKey === col.key) setDragOverGroupKey(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverGroupKey(null);
                  const movedId =
                    draggingRowId || e.dataTransfer.getData('text/plain');
                  setDraggingRowId(null);
                  if (!movedId || !boardGroupProp || readOnly) return;
                  const nextVal =
                    col.key === '__empty__'
                      ? ''
                      : boardGroupProp.type === 'checkbox'
                      ? col.key === 'true'
                      : col.key;
                  handleUpdateCell(movedId, boardGroupProp.id, nextVal);
                }}
                className={`w-64 shrink-0 rounded-xl border p-2.5 space-y-2 transition ${
                  isOver
                    ? 'border-accent bg-accent/10'
                    : 'border-borderSubtle bg-elevated/40'
                }`}
              >
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <OptionPill label={col.label} color={col.color} />
                    <span className="text-[11px] text-textMuted">
                      {col.rows.length}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  {col.rows.map((row) => (
                    <div
                      key={row.id}
                      draggable={!readOnly}
                      onDragStart={(e) => {
                        setDraggingRowId(row.id);
                        e.dataTransfer.setData('text/plain', row.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDraggingRowId(null);
                        setDragOverGroupKey(null);
                      }}
                      onClick={() => setSidePeekRowId(row.id)}
                      className="rounded-lg border border-borderSubtle bg-canvas hover:border-borderStrong p-2.5 space-y-2 cursor-pointer transition shadow-sm"
                    >
                      <div className="text-xs font-medium text-textPrimary">
                        {getRowTitle(row, database.properties)}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {visibleProps
                          .filter(
                            (p) =>
                              p.id !== titleProp.id &&
                              p.id !== boardGroupProp?.id
                          )
                          .map((p) => (
                            <DatabaseCellReadView
                              key={p.id}
                              property={p}
                              value={row.values[p.id] ?? null}
                              row={row}
                              evalContext={evalContext}
                            />
                          ))}
                      </div>
                    </div>
                  ))}
                </div>

                {!readOnly && (
                  <button
                    type="button"
                    onClick={() =>
                      handleAddRow(
                        boardGroupProp && col.key !== '__empty__'
                          ? {
                              [boardGroupProp.id]:
                                boardGroupProp.type === 'checkbox'
                                  ? col.key === 'true'
                                  : col.key,
                            }
                          : {}
                      )
                    }
                    className="w-full flex items-center gap-1.5 px-2 py-1.5 rounded-md text-xs text-textMuted hover:text-textPrimary hover:bg-hover transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ================= 3. LIST VIEW ================= */}
      {activeView.type === 'list' && (
        <div className="rounded-lg border border-borderSubtle divide-y divide-borderSubtle/70 overflow-hidden">
          {processedRows.map((row) => (
            <div
              key={row.id}
              onClick={() => setSidePeekRowId(row.id)}
              className="flex items-center justify-between gap-3 px-3.5 py-2 hover:bg-hover/50 cursor-pointer transition"
            >
              <span className="text-xs font-medium text-textPrimary truncate">
                {getRowTitle(row, database.properties)}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                {visibleProps
                  .filter((p) => p.id !== titleProp.id)
                  .map((p) => (
                    <DatabaseCellReadView
                      key={p.id}
                      property={p}
                      value={row.values[p.id] ?? null}
                    />
                  ))}
              </div>
            </div>
          ))}
          {!readOnly && (
            <button
              type="button"
              onClick={() => handleAddRow()}
              className="w-full flex items-center gap-1.5 px-3.5 py-2 text-xs text-textMuted hover:text-textPrimary hover:bg-hover/40 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New</span>
            </button>
          )}
        </div>
      )}

      {/* ================= 4. GALLERY VIEW ================= */}
      {activeView.type === 'gallery' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {processedRows.map((row, idx) => {
            const tint =
              row.coverColor ?? OPTION_COLORS[idx % OPTION_COLORS.length];
            return (
              <div
                key={row.id}
                onClick={() => setSidePeekRowId(row.id)}
                className="nf-card-lift rounded-xl border border-borderSubtle bg-canvas hover:border-borderStrong overflow-hidden cursor-pointer flex flex-col"
              >
                <div
                  className="h-24 border-b border-borderSubtle/60 flex items-end p-3"
                  style={{
                    backgroundColor: `var(--notion-block-bg-${tint})`,
                  }}
                >
                  <Columns2 className="w-4 h-4 text-textMuted/60" />
                </div>
                <div className="p-3 space-y-2 flex-1">
                  <div className="text-xs font-semibold text-textPrimary truncate">
                    {getRowTitle(row, database.properties)}
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {visibleProps
                      .filter((p) => p.id !== titleProp.id)
                      .map((p) => (
                        <DatabaseCellReadView
                          key={p.id}
                          property={p}
                          value={row.values[p.id] ?? null}
                        />
                      ))}
                  </div>
                </div>
              </div>
            );
          })}

          {!readOnly && (
            <button
              type="button"
              onClick={() => handleAddRow()}
              className="min-h-[140px] rounded-xl border border-dashed border-borderStrong hover:bg-hover/40 flex flex-col items-center justify-center gap-1.5 text-xs text-textMuted hover:text-textPrimary transition"
            >
              <Plus className="w-4 h-4" />
              <span>New</span>
            </button>
          )}
        </div>
      )}

      {/* ================= 5. CALENDAR VIEW ================= */}
      {activeView.type === 'calendar' && (
        <CalendarView
          rows={processedRows}
          properties={database.properties}
          visibleProps={visibleProps}
          titlePropId={titleProp.id}
          view={activeView}
          evalContext={evalContext}
          readOnly={readOnly}
          onUpdateView={updateActiveView}
          onOpenRow={(rowId) => setSidePeekRowId(rowId)}
          onAddRowOnDate={(isoDate, datePropId) => {
            const row = createEmptyRow(database.properties, {
              [datePropId]: isoDate,
            });
            onChangeDatabase({
              ...database,
              rows: [...database.rows, row],
            });
            setSidePeekRowId(row.id);
          }}
          onEnsureDateProperty={() => {
            const dp = createPropertyWithDefaults('Date', 'date');
            onChangeDatabase({
              ...database,
              properties: [...database.properties, dp],
              views: database.views.map((v) => ({
                ...v,
                visiblePropertyIds: [...v.visiblePropertyIds, dp.id],
                datePropertyId: v.id === activeView.id ? dp.id : v.datePropertyId,
              })),
            });
          }}
        />
      )}

      {/* ================= 6. TIMELINE VIEW ================= */}
      {activeView.type === 'timeline' && (
        <TimelineView
          rows={processedRows}
          properties={database.properties}
          view={activeView}
          readOnly={readOnly}
          onUpdateView={updateActiveView}
          onOpenRow={(rowId) => setSidePeekRowId(rowId)}
          onSetRowDate={(rowId, datePropId, isoDate) =>
            handleUpdateCell(rowId, datePropId, isoDate)
          }
          onAddRow={() => handleAddRow()}
        />
      )}

      {/* ================= 7. CHART VIEW ================= */}
      {activeView.type === 'chart' && (
        <ChartView
          rows={processedRows}
          properties={database.properties}
          view={activeView}
          resolveCellValue={resolveCellValue}
          onUpdateView={updateActiveView}
        />
      )}

      {/* ================= 8. FORM VIEW ================= */}
      {activeView.type === 'form' && (
        <FormView
          pageId={pageId}
          pageTitle={pageTitle}
          properties={database.properties}
          view={activeView}
          evalContext={evalContext}
          readOnly={readOnly}
          onUpdateView={updateActiveView}
          onAddPropertyOption={handleAddPropertyOption}
          onSubmitForm={(values) => {
            const newRow = createEmptyRow(database.properties, values);
            let nextSourceDb: DatabaseData = {
              ...database,
              rows: [...database.rows, newRow],
            };
            // Mirror any two-way relation values submitted via the form
            for (const prop of database.properties) {
              if (prop.type !== 'relation') continue;
              const linked = values[prop.id];
              if (!Array.isArray(linked) || linked.length === 0) continue;
              const targetDb = resolveTargetDatabase(
                prop.relationConfig?.targetPageId,
                pageId,
                nextSourceDb,
                registry
              );
              const synced = applyRelationCellChange({
                sourcePageId: pageId ?? '',
                sourceDb: nextSourceDb,
                rowId: newRow.id,
                relationProp: prop,
                nextLinkedRowIds: linked,
                targetDb,
              });
              nextSourceDb = synced.updatedSourceDb;
              if (synced.updatedTargetPageId && synced.updatedTargetDb) {
                void databaseStore.persistDatabase(
                  synced.updatedTargetPageId,
                  synced.updatedTargetDb
                );
              }
            }
            onChangeDatabase(nextSourceDb);
          }}
        />
      )}

      {/* Side Peek Row Drawer */}
      <RowSidePeekDrawer
        row={sidePeekRow}
        properties={database.properties}
        treeNodes={treeNodes}
        evalContext={evalContext}
        readOnly={readOnly}
        onUpdateCell={handleUpdateCell}
        onAddPropertyOption={handleAddPropertyOption}
        onUpdateBody={handleUpdateBody}
        onOpenAsFullPage={(r) => {
          setSidePeekRowId(null);
          onOpenRowAsFullPage(r, database.properties);
        }}
        onDeleteRow={handleDeleteRow}
        onClose={() => setSidePeekRowId(null)}
      />
    </div>
  );
};
