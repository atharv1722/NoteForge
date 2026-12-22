import React, { useState } from 'react';
import { AlertTriangle, ArrowUpRight, ExternalLink, Plus, X } from 'lucide-react';
import type {
  DatabaseCellValue,
  DatabaseData,
  DatabasePropertySchema,
  DatabaseRow,
  NotionColorId,
} from '../../../shared/types';
import {
  getOptionForValue,
  getRowTitle,
  makeDbId,
  OPTION_COLORS,
} from '../../database/databaseHelpers';
import type { DatabaseRegistryEntry } from '../../database/databaseStore';
import {
  computeRollupValue,
  resolveTargetDatabase,
} from '../../database/relationRollupEngine';
import {
  evaluateRowFormula,
  type FormulaEvalResult,
} from '../../database/formulaEngine';

export interface DatabaseEvalContext {
  currentPageId?: string;
  currentDb: DatabaseData;
  registry?: Map<string, DatabaseRegistryEntry>;
}

export const OptionPill: React.FC<{
  label: string;
  color: NotionColorId;
  onRemove?: () => void;
}> = ({ label, color, onRemove }) => (
  <span
    style={{
      backgroundColor: `var(--notion-highlight-${color})`,
      color: `var(--notion-text-${color})`,
    }}
    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium max-w-full truncate"
  >
    <span className="truncate">{label}</span>
    {onRemove && (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onRemove();
        }}
        className="hover:opacity-75 shrink-0"
      >
        <X className="w-2.5 h-2.5" />
      </button>
    )}
  </span>
);

const RollupDisplay: React.FC<{
  property: DatabasePropertySchema;
  computed: DatabaseCellValue;
}> = ({ property, computed }) => {
  const agg = property.rollupConfig?.aggregation ?? 'count';
  if (agg === 'percent_checked') {
    const pct = typeof computed === 'number' ? computed : 0;
    return (
      <div className="flex items-center gap-2 min-w-[84px]">
        <div className="flex-1 h-1.5 rounded-full bg-hover overflow-hidden">
          <div
            style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
            className="h-full bg-accent transition-all"
          />
        </div>
        <span className="font-mono text-[11px] text-textSecondary shrink-0">
          {pct}%
        </span>
      </div>
    );
  }

  if (agg === 'unique_values') {
    const arr = Array.isArray(computed) ? computed : [];
    if (arr.length === 0) {
      return <span className="text-xs text-textMuted">—</span>;
    }
    return (
      <div className="flex items-center gap-1 flex-wrap">
        {arr.map((item) => (
          <OptionPill key={item} label={item} color="gray" />
        ))}
      </div>
    );
  }

  if (computed === null || computed === undefined || computed === '') {
    return <span className="text-xs text-textMuted">—</span>;
  }
  return (
    <span className="font-mono text-xs text-textPrimary">{String(computed)}</span>
  );
};

const FormulaDisplay: React.FC<{
  result: FormulaEvalResult;
  compact?: boolean;
}> = ({ result, compact = false }) => {
  if (!result.ok) {
    return (
      <span
        title={result.error}
        style={{
          backgroundColor: 'var(--notion-highlight-red)',
          color: 'var(--notion-text-red)',
        }}
        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium max-w-full truncate"
      >
        <AlertTriangle className="w-3 h-3 shrink-0" />
        <span className="truncate">{compact ? 'Error' : result.error}</span>
      </span>
    );
  }

  const val = result.value;
  if (val === null || val === undefined || val === '') {
    return <span className="text-xs text-textMuted">—</span>;
  }
  if (typeof val === 'boolean') {
    return (
      <input
        type="checkbox"
        readOnly
        checked={val}
        className="w-3.5 h-3.5 accent-[#2383E2] pointer-events-none"
      />
    );
  }
  if (typeof val === 'number') {
    return <span className="font-mono text-xs text-textPrimary">{String(val)}</span>;
  }
  if (Array.isArray(val)) {
    return (
      <span className="text-xs text-textPrimary truncate">{val.join(', ')}</span>
    );
  }
  return <span className="text-xs text-textPrimary truncate">{val}</span>;
};

export const DatabaseCellReadView: React.FC<{
  property: DatabasePropertySchema;
  value: DatabaseCellValue;
  row?: DatabaseRow;
  evalContext?: DatabaseEvalContext;
}> = ({ property, value, row, evalContext }) => {
  if (property.type === 'relation') {
    const ids = Array.isArray(value) ? value : [];
    if (ids.length === 0) return null;
    const targetDb = evalContext
      ? resolveTargetDatabase(
          property.relationConfig?.targetPageId,
          evalContext.currentPageId,
          evalContext.currentDb,
          evalContext.registry
        )
      : null;
    return (
      <div className="flex items-center gap-1 flex-wrap">
        {ids.map((id) => {
          const targetRow = targetDb?.rows.find((r) => r.id === id);
          const title =
            targetRow && targetDb
              ? getRowTitle(targetRow, targetDb.properties)
              : 'Linked row';
          return (
            <span
              key={id}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-hover/80 border border-borderSubtle text-[11px] text-textPrimary max-w-[160px] truncate"
            >
              <ArrowUpRight className="w-2.5 h-2.5 text-textMuted shrink-0" />
              <span className="truncate">{title}</span>
            </span>
          );
        })}
      </div>
    );
  }

  if (property.type === 'rollup') {
    const computed =
      row && evalContext
        ? computeRollupValue({
            row,
            rollupProp: property,
            currentPageId: evalContext.currentPageId,
            currentDb: evalContext.currentDb,
            registry: evalContext.registry,
          })
        : value;
    return <RollupDisplay property={property} computed={computed} />;
  }

  if (property.type === 'formula') {
    const res: FormulaEvalResult =
      row && evalContext
        ? evaluateRowFormula({
            row,
            formulaProp: property,
            currentPageId: evalContext.currentPageId,
            currentDb: evalContext.currentDb,
            registry: evalContext.registry,
          })
        : { ok: true, value };
    return <FormulaDisplay result={res} compact />;
  }

  if (property.type === 'checkbox') {
    return (
      <input
        type="checkbox"
        readOnly
        checked={Boolean(value)}
        className="w-3.5 h-3.5 accent-[#2383E2] pointer-events-none"
      />
    );
  }

  if (property.type === 'select' || property.type === 'status') {
    const str = String(value ?? '').trim();
    if (!str) return null;
    const opt = getOptionForValue(property, str);
    return <OptionPill label={str} color={opt?.color ?? 'gray'} />;
  }

  if (property.type === 'multi_select') {
    const arr = Array.isArray(value) ? value : [];
    if (arr.length === 0) return null;
    return (
      <div className="flex items-center gap-1 flex-wrap">
        {arr.map((item) => {
          const opt = getOptionForValue(property, item);
          return <OptionPill key={item} label={item} color={opt?.color ?? 'gray'} />;
        })}
      </div>
    );
  }

  if (property.type === 'url') {
    const str = String(value ?? '').trim();
    if (!str) return null;
    return (
      <a
        href={/^https?:\/\//i.test(str) ? str : `https://${str}`}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        className="inline-flex items-center gap-1 text-xs text-textSecondary underline underline-offset-2 hover:text-accent truncate max-w-full"
      >
        <span className="truncate">{str}</span>
        <ExternalLink className="w-3 h-3 shrink-0" />
      </a>
    );
  }

  if (property.type === 'number') {
    if (value === null || value === '' || value === undefined) return null;
    return <span className="font-mono text-xs text-textPrimary">{String(value)}</span>;
  }

  const str = String(value ?? '').trim();
  if (!str) return null;
  return <span className="text-xs text-textPrimary truncate">{str}</span>;
};

export const DatabaseCellEditor: React.FC<{
  property: DatabasePropertySchema;
  value: DatabaseCellValue;
  onChange: (nextVal: DatabaseCellValue) => void;
  onAddOption?: (newLabel: string, color: NotionColorId) => void;
  row?: DatabaseRow;
  evalContext?: DatabaseEvalContext;
  compact?: boolean;
}> = ({
  property,
  value,
  onChange,
  onAddOption,
  row,
  evalContext,
  compact = false,
}) => {
  const [newTag, setNewTag] = useState('');
  const [relPickerOpen, setRelPickerOpen] = useState(false);
  const [relSearch, setRelSearch] = useState('');

  if (property.type === 'rollup') {
    const computed =
      row && evalContext
        ? computeRollupValue({
            row,
            rollupProp: property,
            currentPageId: evalContext.currentPageId,
            currentDb: evalContext.currentDb,
            registry: evalContext.registry,
          })
        : value;
    return <RollupDisplay property={property} computed={computed} />;
  }

  if (property.type === 'formula') {
    const res: FormulaEvalResult =
      row && evalContext
        ? evaluateRowFormula({
            row,
            formulaProp: property,
            currentPageId: evalContext.currentPageId,
            currentDb: evalContext.currentDb,
            registry: evalContext.registry,
          })
        : { ok: true, value };
    return <FormulaDisplay result={res} compact={compact} />;
  }

  if (property.type === 'relation') {
    const linkedIds = Array.isArray(value) ? value : [];
    const targetDb = evalContext
      ? resolveTargetDatabase(
          property.relationConfig?.targetPageId,
          evalContext.currentPageId,
          evalContext.currentDb,
          evalContext.registry
        )
      : null;

    if (!property.relationConfig?.targetPageId || !targetDb) {
      return (
        <span className="text-[11px] text-textMuted italic">
          Select target DB in column header
        </span>
      );
    }

    const toggleLinkedRow = (targetRowId: string) => {
      if (linkedIds.includes(targetRowId)) {
        onChange(linkedIds.filter((id) => id !== targetRowId));
      } else {
        onChange([...linkedIds, targetRowId]);
      }
    };

    const filteredCandidates = targetDb.rows.filter((cand) => {
      if (!relSearch.trim()) return true;
      return getRowTitle(cand, targetDb.properties)
        .toLowerCase()
        .includes(relSearch.trim().toLowerCase());
    });

    return (
      <div className="relative flex items-center gap-1 flex-wrap w-full">
        {linkedIds.map((id) => {
          const targetRow = targetDb.rows.find((r) => r.id === id);
          if (!targetRow) return null;
          const title = getRowTitle(targetRow, targetDb.properties);
          return (
            <span
              key={id}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-hover/80 border border-borderSubtle text-[11px] text-textPrimary max-w-[160px] truncate"
            >
              <ArrowUpRight className="w-2.5 h-2.5 text-accent shrink-0" />
              <span className="truncate">{title}</span>
              <button
                type="button"
                title="Unlink row"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleLinkedRow(id);
                }}
                className="hover:text-[var(--notion-text-red)] shrink-0"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </span>
          );
        })}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setRelPickerOpen((prev) => !prev);
          }}
          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded hover:bg-hover text-[11px] text-textMuted hover:text-textPrimary transition"
        >
          <Plus className="w-3 h-3" />
          {linkedIds.length === 0 && <span>Link</span>}
        </button>

        {relPickerOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute left-0 top-full mt-1 z-50 w-56 rounded-lg notion-popover p-2 space-y-1.5 text-xs"
          >
            <div className="flex items-center justify-between gap-1">
              <input
                type="text"
                value={relSearch}
                onChange={(e) => setRelSearch(e.target.value)}
                placeholder="Search rows..."
                autoFocus
                className="flex-1 px-2 py-1 rounded bg-canvas border border-borderSubtle text-xs text-textPrimary focus:outline-none focus:border-accent"
              />
              <button
                type="button"
                onClick={() => setRelPickerOpen(false)}
                className="p-1 rounded hover:bg-hover text-textMuted"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
            <div className="max-h-44 overflow-y-auto space-y-0.5">
              {filteredCandidates.length === 0 ? (
                <div className="px-2 py-2 text-[11px] text-textMuted text-center">
                  No matching rows
                </div>
              ) : (
                filteredCandidates.map((cand) => {
                  const selected = linkedIds.includes(cand.id);
                  const candTitle = getRowTitle(cand, targetDb.properties);
                  return (
                    <button
                      key={cand.id}
                      type="button"
                      onClick={() => toggleLinkedRow(cand.id)}
                      className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded text-left transition ${
                        selected
                          ? 'bg-accent/15 text-accent font-medium'
                          : 'hover:bg-hover text-textPrimary'
                      }`}
                    >
                      <span className="truncate">{candTitle}</span>
                      {selected && <span className="text-[10px]">Linked</span>}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (property.type === 'checkbox') {
    return (
      <label className="inline-flex items-center cursor-pointer">
        <input
          type="checkbox"
          checked={Boolean(value)}
          onChange={(e) => onChange(e.target.checked)}
          className="w-4 h-4 rounded accent-[#2383E2] cursor-pointer"
        />
      </label>
    );
  }

  if (property.type === 'number') {
    return (
      <input
        type="number"
        value={value === null || value === undefined ? '' : String(value)}
        onChange={(e) => {
          const v = e.target.value;
          onChange(v === '' ? null : Number(v));
        }}
        placeholder={compact ? '' : 'Empty'}
        className="w-full bg-transparent text-xs font-mono text-textPrimary placeholder:text-textMuted/50 focus:outline-none"
      />
    );
  }

  if (property.type === 'date') {
    return (
      <input
        type="date"
        value={typeof value === 'string' ? value : ''}
        onChange={(e) => onChange(e.target.value)}
        className="w-full bg-transparent text-xs text-textPrimary focus:outline-none"
      />
    );
  }

  if (property.type === 'url') {
    const str = typeof value === 'string' ? value : '';
    return (
      <div className="flex items-center gap-1 w-full">
        <input
          type="url"
          value={str}
          onChange={(e) => onChange(e.target.value)}
          placeholder={compact ? '' : 'https://...'}
          className="flex-1 min-w-0 bg-transparent text-xs text-textPrimary placeholder:text-textMuted/50 focus:outline-none"
        />
        {str.trim() && (
          <a
            href={/^https?:\/\//i.test(str) ? str : `https://${str}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            title="Open URL"
            className="p-0.5 rounded hover:bg-hover text-textMuted hover:text-accent shrink-0"
          >
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>
    );
  }

  if (property.type === 'select' || property.type === 'status') {
    const str = typeof value === 'string' ? value : '';
    const options = property.options ?? [];
    const opt = str ? getOptionForValue(property, str) : undefined;
    return (
      <div className="flex items-center gap-1 w-full">
        <select
          aria-label={property.name}
          value={str}
          onChange={(e) => onChange(e.target.value || null)}
          style={
            opt
              ? {
                  backgroundColor: `var(--notion-highlight-${opt.color})`,
                  color: `var(--notion-text-${opt.color})`,
                }
              : undefined
          }
          className="w-full rounded px-1.5 py-0.5 text-[11px] font-medium bg-transparent text-textPrimary focus:outline-none cursor-pointer"
        >
          <option value="" className="bg-elevated text-textMuted">
            Empty
          </option>
          {options.map((o) => (
            <option
              key={o.id}
              value={o.label}
              className="bg-elevated text-textPrimary"
            >
              {o.label}
            </option>
          ))}
        </select>
      </div>
    );
  }

  if (property.type === 'multi_select') {
    const arr = Array.isArray(value) ? value : [];
    const options = property.options ?? [];
    const addTag = (label: string) => {
      const clean = label.trim();
      if (!clean) return;
      if (!options.some((o) => o.label.toLowerCase() === clean.toLowerCase())) {
        const nextColor =
          OPTION_COLORS[options.length % OPTION_COLORS.length] ?? 'blue';
        onAddOption?.(clean, nextColor);
      }
      if (!arr.includes(clean)) {
        onChange([...arr, clean]);
      }
      setNewTag('');
    };

    return (
      <div className="flex items-center gap-1 flex-wrap w-full">
        {arr.map((item) => {
          const opt = getOptionForValue(property, item);
          return (
            <OptionPill
              key={item}
              label={item}
              color={opt?.color ?? 'blue'}
              onRemove={() => onChange(arr.filter((v) => v !== item))}
            />
          );
        })}
        <input
          type="text"
          value={newTag}
          onChange={(e) => setNewTag(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addTag(newTag);
            }
          }}
          placeholder={arr.length === 0 ? 'Add tag...' : '+'}
          className="w-16 flex-1 min-w-[44px] bg-transparent text-[11px] text-textPrimary placeholder:text-textMuted/50 focus:outline-none"
        />
        {newTag.trim() && (
          <button
            type="button"
            onClick={() => addTag(newTag)}
            className="p-0.5 rounded hover:bg-hover text-accent"
            title="Add option"
          >
            <Plus className="w-3 h-3" />
          </button>
        )}
      </div>
    );
  }

  // Default: 'title' or 'text'
  return (
    <input
      type="text"
      value={typeof value === 'string' ? value : ''}
      onChange={(e) => onChange(e.target.value)}
      placeholder={property.type === 'title' ? 'Untitled' : compact ? '' : 'Empty'}
      className={`w-full bg-transparent text-xs text-textPrimary placeholder:text-textMuted/50 focus:outline-none ${
        property.type === 'title' ? 'font-medium' : ''
      }`}
    />
  );
};

export function createPropertyWithDefaults(
  name: string,
  type: DatabasePropertySchema['type'],
  defaults?: {
    targetPageId?: string;
    relationPropertyId?: string;
    targetPropertyId?: string;
  }
): DatabasePropertySchema {
  const base: DatabasePropertySchema = {
    id: makeDbId('prop'),
    name: name.trim() || 'Property',
    type,
    width:
      type === 'checkbox'
        ? 84
        : type === 'number'
        ? 105
        : type === 'relation'
        ? 175
        : type === 'rollup'
        ? 140
        : 150,
  };
  if (type === 'select' || type === 'multi_select') {
    base.options = [
      { id: makeDbId('opt'), label: 'Option 1', color: 'blue' },
      { id: makeDbId('opt'), label: 'Option 2', color: 'green' },
    ];
  } else if (type === 'status') {
    base.options = [
      { id: makeDbId('opt'), label: 'Not started', color: 'gray' },
      { id: makeDbId('opt'), label: 'In progress', color: 'blue' },
      { id: makeDbId('opt'), label: 'Done', color: 'green' },
    ];
  } else if (type === 'relation') {
    base.relationConfig = {
      targetPageId: defaults?.targetPageId ?? '',
      twoWay: false,
      reciprocalPropertyId: null,
    };
  } else if (type === 'rollup') {
    base.rollupConfig = {
      relationPropertyId: defaults?.relationPropertyId ?? '',
      targetPropertyId: defaults?.targetPropertyId ?? '',
      aggregation: 'count',
    };
  } else if (type === 'formula') {
    base.formulaExpression = '';
  }
  return base;
}
