import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import type {
  DatabaseCellValue,
  DatabasePropertySchema,
  DatabaseRow,
  DatabaseViewConfig,
} from '../../../../shared/types';
import { getRowTitle } from '../../../database/databaseHelpers';
import {
  DatabaseCellReadView,
  type DatabaseEvalContext,
} from '../DatabaseCellEditor';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function toIsoDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function normalizeRowDateKey(raw: DatabaseCellValue): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const trimmed = raw.trim();
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const ms = Date.parse(trimmed);
  if (Number.isNaN(ms)) return null;
  return toIsoDateKey(new Date(ms));
}

export const CalendarView: React.FC<{
  rows: DatabaseRow[];
  properties: DatabasePropertySchema[];
  visibleProps: DatabasePropertySchema[];
  titlePropId: string;
  view: DatabaseViewConfig;
  evalContext: DatabaseEvalContext;
  readOnly?: boolean;
  onUpdateView: (patch: Partial<DatabaseViewConfig>) => void;
  onOpenRow: (rowId: string) => void;
  onAddRowOnDate: (isoDate: string, datePropertyId: string) => void;
  onEnsureDateProperty?: () => void;
}> = ({
  rows,
  properties,
  visibleProps,
  titlePropId,
  view,
  evalContext,
  readOnly = false,
  onUpdateView,
  onOpenRow,
  onAddRowOnDate,
  onEnsureDateProperty,
}) => {
  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => toIsoDateKey(today), [today]);

  const [cursorMonth, setCursorMonth] = useState<Date>(
    () => new Date(today.getFullYear(), today.getMonth(), 1)
  );

  const dateProps = useMemo(
    () => properties.filter((p) => p.type === 'date'),
    [properties]
  );

  const activeDateProp = useMemo(() => {
    if (view.datePropertyId) {
      const explicit = dateProps.find((p) => p.id === view.datePropertyId);
      if (explicit) return explicit;
    }
    return dateProps[0] ?? null;
  }, [dateProps, view.datePropertyId]);

  const { days, monthLabel } = useMemo(() => {
    const year = cursorMonth.getFullYear();
    const month = cursorMonth.getMonth();
    const firstOfMonth = new Date(year, month, 1);
    const startOffset = firstOfMonth.getDay();
    const gridStart = new Date(year, month, 1 - startOffset);

    const cells: Array<{ date: Date; iso: string; inCurrentMonth: boolean }> = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(
        gridStart.getFullYear(),
        gridStart.getMonth(),
        gridStart.getDate() + i
      );
      cells.push({
        date: d,
        iso: toIsoDateKey(d),
        inCurrentMonth: d.getMonth() === month,
      });
    }

    const label = firstOfMonth.toLocaleDateString(undefined, {
      month: 'long',
      year: 'numeric',
    });

    return { days: cells, monthLabel: label };
  }, [cursorMonth]);

  const { rowsByDate, unscheduledRows } = useMemo(() => {
    const map = new Map<string, DatabaseRow[]>();
    const unscheduled: DatabaseRow[] = [];
    for (const row of rows) {
      const raw = activeDateProp ? row.values[activeDateProp.id] : row.createdAt;
      const key = normalizeRowDateKey(raw);
      if (!key) {
        unscheduled.push(row);
        continue;
      }
      const bucket = map.get(key);
      if (bucket) bucket.push(row);
      else map.set(key, [row]);
    }
    return { rowsByDate: map, unscheduledRows: unscheduled };
  }, [rows, activeDateProp]);

  const extraCardProps = useMemo(
    () =>
      visibleProps
        .filter((p) => p.id !== titlePropId && p.id !== activeDateProp?.id)
        .slice(0, 2),
    [visibleProps, titlePropId, activeDateProp]
  );

  if (!activeDateProp) {
    return (
      <div
        data-calendar-view="true"
        className="rounded-xl border border-borderSubtle bg-elevated/30 p-8 text-center space-y-3"
      >
        <p className="text-xs text-textSecondary">
          This database does not have a Date property yet.
        </p>
        {!readOnly && onEnsureDateProperty && (
          <button
            type="button"
            onClick={onEnsureDateProperty}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent text-white text-xs font-medium hover:opacity-90 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Date property</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div data-calendar-view="true" className="space-y-3 select-none">
      {/* Month Header */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-textPrimary min-w-[140px]">
            {monthLabel}
          </h3>
          <div className="inline-flex items-center rounded-md border border-borderSubtle bg-canvas overflow-hidden text-xs">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() =>
                setCursorMonth(
                  (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
                )
              }
              className="p-1.5 hover:bg-hover text-textSecondary hover:text-textPrimary transition"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                setCursorMonth(new Date(today.getFullYear(), today.getMonth(), 1))
              }
              className="px-2.5 py-1 hover:bg-hover text-textSecondary hover:text-textPrimary border-x border-borderSubtle transition"
            >
              Today
            </button>
            <button
              type="button"
              aria-label="Next month"
              onClick={() =>
                setCursorMonth(
                  (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
                )
              }
              className="p-1.5 hover:bg-hover text-textSecondary hover:text-textPrimary transition"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {dateProps.length > 1 && (
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-textMuted">Date by:</span>
            <select
              aria-label="Calendar date property"
              value={activeDateProp.id}
              onChange={(e) => onUpdateView({ datePropertyId: e.target.value })}
              className="px-2 py-1 rounded bg-canvas border border-borderSubtle text-xs text-textPrimary"
            >
              {dateProps.map((dp) => (
                <option key={dp.id} value={dp.id}>
                  {dp.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Month Grid */}
      <div className="rounded-xl border border-borderSubtle overflow-hidden bg-canvas">
        <div className="grid grid-cols-7 border-b border-borderSubtle bg-[var(--table-header-bg)]">
          {WEEKDAYS.map((wd) => (
            <div
              key={wd}
              className="px-2.5 py-1.5 text-[11px] font-medium text-textSecondary text-center border-r last:border-r-0 border-borderSubtle"
            >
              {wd}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7">
          {days.map((cell, idx) => {
            const dayRows = rowsByDate.get(cell.iso) ?? [];
            const isToday = cell.iso === todayKey;
            return (
              <div
                key={cell.iso}
                data-calendar-date={cell.iso}
                className={`group/calcell min-h-[108px] p-1.5 border-b border-r border-borderSubtle/80 flex flex-col gap-1 transition ${
                  idx % 7 === 6 ? 'border-r-0' : ''
                } ${idx >= 35 ? 'border-b-0' : ''} ${
                  cell.inCurrentMonth ? 'bg-canvas' : 'bg-elevated/25'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`w-6 h-6 rounded-full inline-flex items-center justify-center text-[11px] ${
                      isToday
                        ? 'bg-accent text-white font-semibold'
                        : cell.inCurrentMonth
                        ? 'text-textSecondary'
                        : 'text-textMuted/50'
                    }`}
                  >
                    {cell.date.getDate()}
                  </span>

                  {!readOnly && (
                    <button
                      type="button"
                      aria-label={`Add item on ${cell.iso}`}
                      title={`Add item on ${cell.iso}`}
                      onClick={() => onAddRowOnDate(cell.iso, activeDateProp.id)}
                      className="opacity-0 group-hover/calcell:opacity-100 p-0.5 rounded hover:bg-hover text-textMuted hover:text-textPrimary transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="space-y-1 flex-1">
                  {dayRows.map((row) => (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => onOpenRow(row.id)}
                      className="w-full text-left rounded-md border border-borderSubtle bg-elevated/60 hover:bg-hover hover:border-borderStrong px-1.5 py-1 space-y-0.5 transition"
                    >
                      <div className="text-[11px] font-medium text-textPrimary truncate">
                        {getRowTitle(row, properties)}
                      </div>
                      {extraCardProps.length > 0 && (
                        <div className="flex items-center gap-1 flex-wrap">
                          {extraCardProps.map((ep) => (
                            <DatabaseCellReadView
                              key={ep.id}
                              property={ep}
                              value={row.values[ep.id] ?? null}
                              row={row}
                              evalContext={evalContext}
                            />
                          ))}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Unscheduled Items Footer */}
      {unscheduledRows.length > 0 && (
        <div className="rounded-lg border border-borderSubtle bg-elevated/30 px-3 py-2 space-y-1.5">
          <div className="text-[11px] font-medium text-textMuted">
            No {activeDateProp.name} ({unscheduledRows.length})
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {unscheduledRows.map((row) => (
              <button
                key={row.id}
                type="button"
                onClick={() => onOpenRow(row.id)}
                className="px-2 py-1 rounded-md border border-borderSubtle bg-canvas hover:bg-hover text-xs text-textPrimary transition"
              >
                {getRowTitle(row, properties)}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
