import React, { useState } from 'react';
import {
  ArrowUpDown,
  Columns3,
  Filter,
  Layers,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  DatabaseFilterOperator,
  DatabasePropertySchema,
  DatabaseViewConfig,
} from '../../../shared/types';
import {
  getOperatorsForPropertyType,
  makeDbId,
} from '../../database/databaseHelpers';

export const DatabaseToolbar: React.FC<{
  properties: DatabasePropertySchema[];
  view: DatabaseViewConfig;
  onUpdateView: (patch: Partial<DatabaseViewConfig>) => void;
  onAddRow: () => void;
}> = ({ properties, view, onUpdateView, onAddRow }) => {
  const [openPanel, setOpenPanel] = useState<
    'none' | 'filter' | 'sort' | 'group' | 'props'
  >('none');

  const togglePanel = (p: 'filter' | 'sort' | 'group' | 'props') => {
    setOpenPanel((curr) => (curr === p ? 'none' : p));
  };

  const handleAddFilter = () => {
    const firstProp = properties[0];
    if (!firstProp) return;
    const defaultOp = getOperatorsForPropertyType(firstProp.type)[0]?.value ?? 'contains';
    onUpdateView({
      filters: [
        ...view.filters,
        {
          id: makeDbId('flt'),
          propertyId: firstProp.id,
          operator: defaultOp,
          value: '',
        },
      ],
    });
  };

  const handleAddSort = () => {
    const unused =
      properties.find((p) => !view.sorts.some((s) => s.propertyId === p.id)) ??
      properties[0];
    if (!unused) return;
    onUpdateView({
      sorts: [
        ...view.sorts,
        { id: makeDbId('srt'), propertyId: unused.id, direction: 'asc' },
      ],
    });
  };

  const toggleVisibleProp = (propId: string) => {
    const set = new Set(view.visiblePropertyIds);
    if (set.has(propId)) {
      if (set.size <= 1) return;
      set.delete(propId);
    } else {
      set.add(propId);
    }
    onUpdateView({ visiblePropertyIds: Array.from(set) });
  };

  const groupableProps = properties.filter(
    (p) =>
      p.type === 'status' ||
      p.type === 'select' ||
      p.type === 'checkbox' ||
      p.type === 'text'
  );

  return (
    <div className="space-y-2 select-none">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1 flex-wrap text-xs">
          <button
            type="button"
            onClick={() => togglePanel('filter')}
            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md transition ${
              view.filters.length > 0 || openPanel === 'filter'
                ? 'bg-accent/15 text-accent font-medium'
                : 'text-textSecondary hover:text-textPrimary hover:bg-hover'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>
              Filter{view.filters.length > 0 ? ` (${view.filters.length})` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() => togglePanel('sort')}
            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md transition ${
              view.sorts.length > 0 || openPanel === 'sort'
                ? 'bg-accent/15 text-accent font-medium'
                : 'text-textSecondary hover:text-textPrimary hover:bg-hover'
            }`}
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            <span>
              Sort{view.sorts.length > 0 ? ` (${view.sorts.length})` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() => togglePanel('group')}
            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md transition ${
              view.groupByPropertyId || openPanel === 'group'
                ? 'bg-accent/15 text-accent font-medium'
                : 'text-textSecondary hover:text-textPrimary hover:bg-hover'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Group</span>
          </button>

          <button
            type="button"
            onClick={() => togglePanel('props')}
            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md transition ${
              openPanel === 'props'
                ? 'bg-hover text-textPrimary font-medium'
                : 'text-textSecondary hover:text-textPrimary hover:bg-hover'
            }`}
          >
            <Columns3 className="w-3.5 h-3.5" />
            <span>Properties</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onAddRow}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-accent text-white text-xs font-medium hover:opacity-90 transition"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New</span>
        </button>
      </div>

      {/* Filter Builder Panel */}
      {openPanel === 'filter' && (
        <div className="p-3 rounded-lg border border-borderSubtle bg-elevated/60 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-medium text-textSecondary">
                Match
              </span>
              <select
                aria-label="Filter combinator"
                value={view.filterCombinator}
                onChange={(e) =>
                  onUpdateView({
                    filterCombinator: e.target.value as 'and' | 'or',
                  })
                }
                className="px-2 py-0.5 rounded bg-canvas border border-borderSubtle text-xs text-textPrimary"
              >
                <option value="and">All rules (AND)</option>
                <option value="or">Any rule (OR)</option>
              </select>
            </div>
            {view.filters.length > 0 && (
              <button
                type="button"
                onClick={() => onUpdateView({ filters: [] })}
                className="text-[11px] text-textMuted hover:text-textPrimary"
              >
                Clear all
              </button>
            )}
          </div>

          {view.filters.map((rule) => {
            const prop =
              properties.find((p) => p.id === rule.propertyId) ?? properties[0];
            const ops = getOperatorsForPropertyType(prop?.type ?? 'text');
            const needsValue = ![
              'is_empty',
              'is_not_empty',
              'is_checked',
              'is_unchecked',
            ].includes(rule.operator);

            return (
              <div key={rule.id} className="flex items-center gap-1.5 flex-wrap">
                <select
                  aria-label="Filter property"
                  value={rule.propertyId}
                  onChange={(e) => {
                    const nextProp = properties.find(
                      (p) => p.id === e.target.value
                    );
                    const nextOp =
                      getOperatorsForPropertyType(nextProp?.type ?? 'text')[0]
                        ?.value ?? 'contains';
                    onUpdateView({
                      filters: view.filters.map((f) =>
                        f.id === rule.id
                          ? {
                              ...f,
                              propertyId: e.target.value,
                              operator: nextOp,
                              value: '',
                            }
                          : f
                      ),
                    });
                  }}
                  className="px-2 py-1 rounded bg-canvas border border-borderSubtle text-xs text-textPrimary"
                >
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter operator"
                  value={rule.operator}
                  onChange={(e) =>
                    onUpdateView({
                      filters: view.filters.map((f) =>
                        f.id === rule.id
                          ? {
                              ...f,
                              operator: e.target.value as DatabaseFilterOperator,
                            }
                          : f
                      ),
                    })
                  }
                  className="px-2 py-1 rounded bg-canvas border border-borderSubtle text-xs text-textPrimary"
                >
                  {ops.map((op) => (
                    <option key={op.value} value={op.value}>
                      {op.label}
                    </option>
                  ))}
                </select>

                {needsValue &&
                  (prop?.type === 'select' || prop?.type === 'status' ? (
                    <select
                      aria-label="Filter value"
                      value={rule.value}
                      onChange={(e) =>
                        onUpdateView({
                          filters: view.filters.map((f) =>
                            f.id === rule.id ? { ...f, value: e.target.value } : f
                          ),
                        })
                      }
                      className="px-2 py-1 rounded bg-canvas border border-borderSubtle text-xs text-textPrimary min-w-[120px]"
                    >
                      <option value="">Select value...</option>
                      {(prop.options ?? []).map((o) => (
                        <option key={o.id} value={o.label}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={prop?.type === 'number' ? 'number' : 'text'}
                      value={rule.value}
                      onChange={(e) =>
                        onUpdateView({
                          filters: view.filters.map((f) =>
                            f.id === rule.id ? { ...f, value: e.target.value } : f
                          ),
                        })
                      }
                      placeholder="Value..."
                      className="px-2 py-1 rounded bg-canvas border border-borderSubtle text-xs text-textPrimary w-36 focus:outline-none focus:border-accent"
                    />
                  ))}

                <button
                  type="button"
                  title="Remove filter"
                  onClick={() =>
                    onUpdateView({
                      filters: view.filters.filter((f) => f.id !== rule.id),
                    })
                  }
                  className="p-1 rounded hover:bg-hover text-textMuted hover:text-[var(--notion-text-red)]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}

          <button
            type="button"
            onClick={handleAddFilter}
            className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-hover text-textSecondary hover:text-textPrimary text-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add filter rule</span>
          </button>
        </div>
      )}

      {/* Sort Stack Panel */}
      {openPanel === 'sort' && (
        <div className="p-3 rounded-lg border border-borderSubtle bg-elevated/60 space-y-2 text-xs">
          {view.sorts.map((sort) => (
            <div key={sort.id} className="flex items-center gap-1.5 flex-wrap">
              <select
                aria-label="Sort property"
                value={sort.propertyId}
                onChange={(e) =>
                  onUpdateView({
                    sorts: view.sorts.map((s) =>
                      s.id === sort.id ? { ...s, propertyId: e.target.value } : s
                    ),
                  })
                }
                className="px-2 py-1 rounded bg-canvas border border-borderSubtle text-xs text-textPrimary"
              >
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Sort direction"
                value={sort.direction}
                onChange={(e) =>
                  onUpdateView({
                    sorts: view.sorts.map((s) =>
                      s.id === sort.id
                        ? { ...s, direction: e.target.value as 'asc' | 'desc' }
                        : s
                    ),
                  })
                }
                className="px-2 py-1 rounded bg-canvas border border-borderSubtle text-xs text-textPrimary"
              >
                <option value="asc">Ascending</option>
                <option value="desc">Descending</option>
              </select>

              <button
                type="button"
                title="Remove sort"
                onClick={() =>
                  onUpdateView({
                    sorts: view.sorts.filter((s) => s.id !== sort.id),
                  })
                }
                className="p-1 rounded hover:bg-hover text-textMuted hover:text-[var(--notion-text-red)]"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleAddSort}
              className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-hover text-textSecondary hover:text-textPrimary text-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add sort</span>
            </button>
            {view.sorts.length > 0 && (
              <button
                type="button"
                onClick={() => onUpdateView({ sorts: [] })}
                className="text-[11px] text-textMuted hover:text-textPrimary"
              >
                Clear sorts
              </button>
            )}
          </div>
        </div>
      )}

      {/* Group By Panel */}
      {openPanel === 'group' && (
        <div className="p-3 rounded-lg border border-borderSubtle bg-elevated/60 flex items-center gap-2 text-xs">
          <span className="text-textSecondary">Group by:</span>
          <select
            aria-label="Group by property"
            value={view.groupByPropertyId ?? ''}
            onChange={(e) =>
              onUpdateView({ groupByPropertyId: e.target.value || null })
            }
            className="px-2 py-1 rounded bg-canvas border border-borderSubtle text-xs text-textPrimary"
          >
            <option value="">None</option>
            {groupableProps.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Visible Properties Panel */}
      {openPanel === 'props' && (
        <div className="p-3 rounded-lg border border-borderSubtle bg-elevated/60 flex items-center gap-2 flex-wrap text-xs">
          <span className="text-textSecondary mr-1">Visible properties:</span>
          {properties.map((p) => {
            const visible = view.visiblePropertyIds.includes(p.id);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => toggleVisibleProp(p.id)}
                className={`px-2 py-1 rounded-md border text-[11px] transition ${
                  visible
                    ? 'border-accent/60 bg-accent/10 text-textPrimary font-medium'
                    : 'border-borderSubtle text-textMuted hover:text-textPrimary'
                }`}
              >
                {p.name}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
