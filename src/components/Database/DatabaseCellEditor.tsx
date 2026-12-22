import React, { useState } from 'react';
import { ExternalLink, Plus, X } from 'lucide-react';
import type {
  DatabaseCellValue,
  DatabasePropertySchema,
  NotionColorId,
} from '../../../shared/types';
import {
  getOptionForValue,
  makeDbId,
  OPTION_COLORS,
} from '../../database/databaseHelpers';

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

export const DatabaseCellReadView: React.FC<{
  property: DatabasePropertySchema;
  value: DatabaseCellValue;
}> = ({ property, value }) => {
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
  compact?: boolean;
}> = ({ property, value, onChange, onAddOption, compact = false }) => {
  const [newTag, setNewTag] = useState('');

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
  type: DatabasePropertySchema['type']
): DatabasePropertySchema {
  const base: DatabasePropertySchema = {
    id: makeDbId('prop'),
    name: name.trim() || 'Property',
    type,
    width: type === 'checkbox' ? 84 : type === 'number' ? 105 : 150,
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
  }
  return base;
}
