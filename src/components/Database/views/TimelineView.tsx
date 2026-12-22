import React, { useMemo, useState } from 'react';
import { CalendarClock, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import type {
  DatabaseCellValue,
  DatabasePropertySchema,
  DatabaseRow,
  DatabaseViewConfig,
  TimelineZoomLevel,
} from '../../../../shared/types';
import {
  getRowTitle,
  groupRowsByProperty,
} from '../../../database/databaseHelpers';
import { OptionPill } from '../DatabaseCellEditor';

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfUtcDayMs(d: Date): number {
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
}

function parseIsoToDayMs(raw: DatabaseCellValue): number | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const trimmed = raw.trim();
  const m = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) {
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) return null;
  const dt = new Date(parsed);
  return Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate());
}

function toIsoDate(dayMs: number): string {
  const d = new Date(dayMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const ZOOM_CONFIG: Record<
  TimelineZoomLevel,
  { label: string; totalDays: number; dayPx: number; stepDays: number }
> = {
  day: { label: 'Day', totalDays: 21, dayPx: 44, stepDays: 7 },
  week: { label: 'Week', totalDays: 42, dayPx: 22, stepDays: 14 },
  month: { label: 'Month', totalDays: 90, dayPx: 11, stepDays: 30 },
};

export const TimelineView: React.FC<{
  rows: DatabaseRow[];
  properties: DatabasePropertySchema[];
  view: DatabaseViewConfig;
  readOnly?: boolean;
  onUpdateView: (patch: Partial<DatabaseViewConfig>) => void;
  onOpenRow: (rowId: string) => void;
  onSetRowDate: (rowId: string, datePropertyId: string, isoDate: string) => void;
  onAddRow: () => void;
}> = ({
  rows,
  properties,
  view,
  readOnly = false,
  onUpdateView,
  onOpenRow,
  onSetRowDate,
  onAddRow,
}) => {
  const zoom: TimelineZoomLevel = view.timelineZoom ?? 'week';
  const cfg = ZOOM_CONFIG[zoom];

  const todayMs = useMemo(() => startOfUtcDayMs(new Date()), []);
  const [anchorMs, setAnchorMs] = useState<number>(
    () => todayMs - Math.floor(cfg.totalDays * 0.25) * DAY_MS
  );

  const dateProps = useMemo(
    () => properties.filter((p) => p.type === 'date'),
    [properties]
  );

  const startProp = useMemo(() => {
    if (view.datePropertyId) {
      const explicit = dateProps.find((p) => p.id === view.datePropertyId);
      if (explicit) return explicit;
    }
    return dateProps[0] ?? null;
  }, [dateProps, view.datePropertyId]);

  const endProp = useMemo(() => {
    if (view.endDatePropertyId) {
      return dateProps.find((p) => p.id === view.endDatePropertyId) ?? null;
    }
    return dateProps.length > 1 ? dateProps[1] : null;
  }, [dateProps, view.endDatePropertyId]);

  const groupProp = useMemo(() => {
    if (!view.groupByPropertyId) return undefined;
    return properties.find((p) => p.id === view.groupByPropertyId);
  }, [properties, view.groupByPropertyId]);

  const groups = useMemo(
    () => groupRowsByProperty(rows, groupProp),
    [rows, groupProp]
  );

  const windowStartMs = anchorMs;
  const windowEndMs = windowStartMs + cfg.totalDays * DAY_MS;
  const totalWidthPx = cfg.totalDays * cfg.dayPx;

  const ticks = useMemo(() => {
    const list: Array<{ dayIndex: number; label: string; isToday: boolean }> = [];
    const stride = zoom === 'day' ? 1 : zoom === 'week' ? 3 : 7;
    for (let i = 0; i < cfg.totalDays; i += stride) {
      const ms = windowStartMs + i * DAY_MS;
      const d = new Date(ms);
      const label = d.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      });
      list.push({
        dayIndex: i,
        label,
        isToday: ms === todayMs,
      });
    }
    return list;
  }, [cfg.totalDays, todayMs, windowStartMs, zoom]);

  const todayOffsetPx =
    todayMs >= windowStartMs && todayMs <= windowEndMs
      ? ((todayMs - windowStartMs) / DAY_MS) * cfg.dayPx
      : null;

  return (
    <div
      data-timeline-view="true"
      data-timeline-zoom={zoom}
      className="space-y-3 select-none"
    >
      {/* Timeline Controls */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center rounded-md border border-borderSubtle bg-canvas overflow-hidden text-xs">
            <button
              type="button"
              aria-label="Shift timeline earlier"
              onClick={() => setAnchorMs((m) => m - cfg.stepDays * DAY_MS)}
              className="p-1.5 hover:bg-hover text-textSecondary hover:text-textPrimary transition"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                setAnchorMs(todayMs - Math.floor(cfg.totalDays * 0.25) * DAY_MS)
              }
              className="px-2.5 py-1 hover:bg-hover text-textSecondary hover:text-textPrimary border-x border-borderSubtle transition"
            >
              Today
            </button>
            <button
              type="button"
              aria-label="Shift timeline later"
              onClick={() => setAnchorMs((m) => m + cfg.stepDays * DAY_MS)}
              className="p-1.5 hover:bg-hover text-textSecondary hover:text-textPrimary transition"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {dateProps.length > 1 && startProp && (
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-textMuted">Start:</span>
              <select
                aria-label="Timeline start date property"
                value={startProp.id}
                onChange={(e) =>
                  onUpdateView({ datePropertyId: e.target.value })
                }
                className="px-2 py-1 rounded bg-canvas border border-borderSubtle text-xs text-textPrimary"
              >
                {dateProps.map((dp) => (
                  <option key={dp.id} value={dp.id}>
                    {dp.name}
                  </option>
                ))}
              </select>

              <span className="text-textMuted ml-1">End:</span>
              <select
                aria-label="Timeline end date property"
                value={endProp?.id ?? ''}
                onChange={(e) =>
                  onUpdateView({ endDatePropertyId: e.target.value || null })
                }
                className="px-2 py-1 rounded bg-canvas border border-borderSubtle text-xs text-textPrimary"
              >
                <option value="">Single date</option>
                {dateProps
                  .filter((dp) => dp.id !== startProp.id)
                  .map((dp) => (
                    <option key={dp.id} value={dp.id}>
                      {dp.name}
                    </option>
                  ))}
              </select>
            </div>
          )}
        </div>

        {/* Day / Week / Month Zoom Toggle */}
        <div className="inline-flex items-center rounded-md border border-borderSubtle bg-canvas p-0.5 text-xs">
          {(['day', 'week', 'month'] as TimelineZoomLevel[]).map((z) => (
            <button
              key={z}
              type="button"
              onClick={() => {
                onUpdateView({ timelineZoom: z });
                setAnchorMs(
                  todayMs - Math.floor(ZOOM_CONFIG[z].totalDays * 0.25) * DAY_MS
                );
              }}
              className={`px-2.5 py-0.5 rounded transition ${
                zoom === z
                  ? 'bg-hover text-textPrimary font-medium'
                  : 'text-textMuted hover:text-textPrimary'
              }`}
            >
              {ZOOM_CONFIG[z].label}
            </button>
          ))}
        </div>
      </div>

      {/* Timeline Split Grid */}
      <div className="rounded-xl border border-borderSubtle overflow-hidden bg-canvas flex">
        {/* Left Pinned Row Titles */}
        <div className="w-52 shrink-0 border-r border-borderSubtle bg-elevated/20">
          <div className="h-9 px-3 border-b border-borderSubtle bg-[var(--table-header-bg)] flex items-center text-[11px] font-medium text-textSecondary">
            Items ({rows.length})
          </div>
          <div>
            {groups.map((group) => (
              <React.Fragment key={group.key}>
                {groupProp && (
                  <div className="h-7 px-2.5 bg-elevated/50 border-b border-borderSubtle/70 flex items-center gap-1.5">
                    <OptionPill label={group.label} color={group.color} />
                    <span className="text-[10px] text-textMuted">
                      {group.rows.length}
                    </span>
                  </div>
                )}
                {group.rows.map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => onOpenRow(row.id)}
                    className="w-full h-10 px-3 border-b border-borderSubtle/60 flex items-center justify-between text-left text-xs text-textPrimary hover:bg-hover/50 transition"
                  >
                    <span className="truncate font-medium">
                      {getRowTitle(row, properties)}
                    </span>
                  </button>
                ))}
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* Right Scrollable Horizontal Bars */}
        <div className="flex-1 overflow-x-auto">
          <div style={{ width: totalWidthPx }} className="relative">
            {/* Date Ticks Header */}
            <div className="h-9 border-b border-borderSubtle bg-[var(--table-header-bg)] relative flex items-center">
              {ticks.map((tick) => (
                <div
                  key={tick.dayIndex}
                  style={{ left: tick.dayIndex * cfg.dayPx }}
                  className="absolute top-0 bottom-0 border-l border-borderSubtle/60 pl-1.5 flex items-center text-[10px] text-textMuted whitespace-nowrap"
                >
                  {tick.label}
                </div>
              ))}
            </div>

            {/* Today Vertical Marker */}
            {todayOffsetPx !== null && (
              <div
                style={{ left: todayOffsetPx }}
                className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-accent/70 z-10"
              />
            )}

            {/* Lanes */}
            {groups.map((group) => (
              <React.Fragment key={group.key}>
                {groupProp && (
                  <div className="h-7 bg-elevated/30 border-b border-borderSubtle/70" />
                )}
                {group.rows.map((row) => {
                  const sMs = startProp
                    ? parseIsoToDayMs(row.values[startProp.id])
                    : parseIsoToDayMs(row.createdAt);
                  const eMsRaw = endProp
                    ? parseIsoToDayMs(row.values[endProp.id])
                    : null;
                  const eMs =
                    sMs !== null
                      ? eMsRaw !== null && eMsRaw >= sMs
                        ? eMsRaw
                        : sMs
                      : null;

                  const hasBar =
                    sMs !== null &&
                    eMs !== null &&
                    eMs >= windowStartMs &&
                    sMs <= windowEndMs;

                  const clampedStart =
                    sMs !== null ? Math.max(sMs, windowStartMs) : 0;
                  const clampedEnd =
                    eMs !== null ? Math.min(eMs + DAY_MS, windowEndMs) : 0;
                  const leftPx =
                    ((clampedStart - windowStartMs) / DAY_MS) * cfg.dayPx;
                  const widthPx = Math.max(
                    84,
                    ((clampedEnd - clampedStart) / DAY_MS) * cfg.dayPx
                  );

                  return (
                    <div
                      key={row.id}
                      className="h-10 border-b border-borderSubtle/60 relative flex items-center"
                    >
                      {hasBar ? (
                        <button
                          type="button"
                          data-timeline-bar={row.id}
                          onClick={() => onOpenRow(row.id)}
                          style={{ left: leftPx, width: widthPx }}
                          className="absolute h-6 px-2.5 rounded-md bg-accent/20 border border-accent/50 hover:bg-accent/30 text-[11px] font-medium text-textPrimary truncate flex items-center z-20 transition"
                        >
                          {getRowTitle(row, properties)}
                        </button>
                      ) : sMs === null && startProp && !readOnly ? (
                        <button
                          type="button"
                          onClick={() =>
                            onSetRowDate(
                              row.id,
                              startProp.id,
                              toIsoDate(todayMs)
                            )
                          }
                          style={{ left: Math.max(12, todayOffsetPx ?? 16) }}
                          className="absolute inline-flex items-center gap-1 px-2 py-0.5 rounded border border-dashed border-borderStrong text-[10px] text-textMuted hover:text-textPrimary hover:bg-hover transition"
                        >
                          <CalendarClock className="w-3 h-3" />
                          <span>Schedule today</span>
                        </button>
                      ) : null}
                    </div>
                  );
                })}
              </React.Fragment>
            ))}
          </div>
        </div>
      </div>

      {!readOnly && (
        <button
          type="button"
          onClick={onAddRow}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs text-textMuted hover:text-textPrimary hover:bg-hover transition"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New item</span>
        </button>
      )}
    </div>
  );
};
