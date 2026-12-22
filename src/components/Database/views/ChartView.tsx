import React, { useMemo } from 'react';
import { BarChart3, PieChart, TrendingUp } from 'lucide-react';
import type {
  DatabaseCellValue,
  DatabaseChartMetric,
  DatabaseChartType,
  DatabasePropertySchema,
  DatabaseRow,
  DatabaseViewConfig,
  NotionColorId,
} from '../../../../shared/types';
import {
  groupRowsByProperty,
  type CellValueResolver,
} from '../../../database/databaseHelpers';

const CHART_PALETTE_HEX: Record<NotionColorId, string> = {
  default: '#2383E2',
  blue: '#2383E2',
  green: '#0F7B6C',
  orange: '#D9730D',
  purple: '#9065B0',
  yellow: '#DFAB01',
  red: '#E03E3E',
  pink: '#AD1A72',
  brown: '#64473A',
  gray: '#787774',
};

const FALLBACK_SWATCHES = [
  '#2383E2',
  '#0F7B6C',
  '#D9730D',
  '#9065B0',
  '#DFAB01',
  '#E03E3E',
  '#AD1A72',
  '#787774',
];

export const ChartView: React.FC<{
  rows: DatabaseRow[];
  properties: DatabasePropertySchema[];
  view: DatabaseViewConfig;
  resolveCellValue: CellValueResolver;
  onUpdateView: (patch: Partial<DatabaseViewConfig>) => void;
}> = ({ rows, properties, view, resolveCellValue, onUpdateView }) => {
  const chartType: DatabaseChartType = view.chartType ?? 'bar';
  const metric: DatabaseChartMetric = view.chartMetric ?? 'count';

  const categoryProps = useMemo(
    () =>
      properties.filter(
        (p) =>
          p.type === 'status' ||
          p.type === 'select' ||
          p.type === 'checkbox' ||
          p.type === 'text' ||
          p.type === 'title'
      ),
    [properties]
  );

  const numericProps = useMemo(
    () =>
      properties.filter(
        (p) =>
          p.type === 'number' || p.type === 'rollup' || p.type === 'formula'
      ),
    [properties]
  );

  const activeCategoryProp = useMemo(() => {
    if (view.groupByPropertyId) {
      const explicit = properties.find((p) => p.id === view.groupByPropertyId);
      if (explicit) return explicit;
    }
    return (
      properties.find((p) => p.type === 'status') ??
      properties.find((p) => p.type === 'select') ??
      categoryProps[0]
    );
  }, [properties, categoryProps, view.groupByPropertyId]);

  const activeValueProp = useMemo(() => {
    if (view.chartValuePropertyId) {
      const explicit = numericProps.find(
        (p) => p.id === view.chartValuePropertyId
      );
      if (explicit) return explicit;
    }
    return numericProps[0] ?? null;
  }, [numericProps, view.chartValuePropertyId]);

  const series = useMemo(() => {
    const groups = groupRowsByProperty(rows, activeCategoryProp);
    return groups.map((g, idx) => {
      let val = 0;
      if (metric === 'count' || !activeValueProp) {
        val = g.rows.length;
      } else {
        const nums: number[] = [];
        for (const r of g.rows) {
          const raw: DatabaseCellValue = resolveCellValue(r, activeValueProp);
          if (raw === null || raw === undefined || raw === '') continue;
          const n = Number(raw);
          if (Number.isFinite(n)) nums.push(n);
        }
        if (metric === 'sum') {
          val = Math.round(nums.reduce((a, b) => a + b, 0) * 100) / 100;
        } else if (metric === 'avg') {
          val =
            nums.length > 0
              ? Math.round(
                  (nums.reduce((a, b) => a + b, 0) / nums.length) * 100
                ) / 100
              : 0;
        }
      }
      const hex =
        g.color && g.color !== 'gray'
          ? CHART_PALETTE_HEX[g.color]
          : FALLBACK_SWATCHES[idx % FALLBACK_SWATCHES.length];
      return {
        key: g.key,
        label: g.label,
        value: Math.max(0, val),
        color: hex,
      };
    });
  }, [rows, activeCategoryProp, metric, activeValueProp, resolveCellValue]);

  const maxValue = useMemo(
    () => Math.max(1, ...series.map((s) => s.value)),
    [series]
  );
  const totalValue = useMemo(
    () => series.reduce((acc, s) => acc + s.value, 0),
    [series]
  );

  const svgWidth = 640;
  const svgHeight = 280;
  const padLeft = 48;
  const padRight = 24;
  const padTop = 24;
  const padBottom = 46;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  return (
    <div data-chart-view="true" className="space-y-3 select-none">
      {/* Chart Config Toolbar */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="inline-flex items-center rounded-md border border-borderSubtle bg-canvas p-0.5 text-xs">
          {(
            [
              { id: 'bar', label: 'Bar', Icon: BarChart3 },
              { id: 'line', label: 'Line', Icon: TrendingUp },
              { id: 'pie', label: 'Pie', Icon: PieChart },
            ] as Array<{
              id: DatabaseChartType;
              label: string;
              Icon: React.FC<{ className?: string }>;
            }>
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onUpdateView({ chartType: id })}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded transition ${
                chartType === id
                  ? 'bg-hover text-textPrimary font-medium'
                  : 'text-textMuted hover:text-textPrimary'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-wrap text-xs">
          <span className="text-textMuted">X-axis:</span>
          <select
            aria-label="Chart category property"
            value={activeCategoryProp?.id ?? ''}
            onChange={(e) =>
              onUpdateView({ groupByPropertyId: e.target.value || null })
            }
            className="px-2 py-1 rounded bg-canvas border border-borderSubtle text-xs text-textPrimary"
          >
            {categoryProps.map((cp) => (
              <option key={cp.id} value={cp.id}>
                {cp.name}
              </option>
            ))}
          </select>

          <span className="text-textMuted ml-1">Y-axis:</span>
          <select
            aria-label="Chart metric"
            value={metric}
            onChange={(e) =>
              onUpdateView({
                chartMetric: e.target.value as DatabaseChartMetric,
              })
            }
            className="px-2 py-1 rounded bg-canvas border border-borderSubtle text-xs text-textPrimary"
          >
            <option value="count">Count</option>
            {numericProps.length > 0 && <option value="sum">Sum</option>}
            {numericProps.length > 0 && <option value="avg">Average</option>}
          </select>

          {metric !== 'count' && numericProps.length > 0 && (
            <select
              aria-label="Chart numeric value property"
              value={activeValueProp?.id ?? ''}
              onChange={(e) =>
                onUpdateView({ chartValuePropertyId: e.target.value })
              }
              className="px-2 py-1 rounded bg-canvas border border-borderSubtle text-xs text-textPrimary"
            >
              {numericProps.map((np) => (
                <option key={np.id} value={np.id}>
                  {np.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* SVG Canvas */}
      <div className="rounded-xl border border-borderSubtle bg-canvas p-5">
        {series.length === 0 ? (
          <div className="py-12 text-center text-xs text-textMuted">
            No data to chart yet
          </div>
        ) : chartType === 'pie' ? (
          <div className="flex flex-col sm:flex-row items-center justify-center gap-8 py-4">
            <svg
              viewBox="0 0 220 220"
              className="w-48 h-48 shrink-0"
              aria-label="Database pie chart"
            >
              {totalValue === 0 ? (
                <circle
                  cx={110}
                  cy={110}
                  r={80}
                  fill="none"
                  stroke="currentColor"
                  className="text-borderSubtle"
                  strokeWidth={24}
                />
              ) : (
                (() => {
                  const r = 74;
                  const cx = 110;
                  const cy = 110;
                  const circumference = 2 * Math.PI * r;
                  let accRatio = 0;

                  return series.map((item) => {
                    const ratio = item.value / totalValue;
                    const dash = ratio * circumference;
                    const offset = -accRatio * circumference;
                    accRatio += ratio;
                    return (
                      <circle
                        key={item.key}
                        cx={cx}
                        cy={cy}
                        r={r}
                        fill="transparent"
                        stroke={item.color}
                        strokeWidth={32}
                        strokeDasharray={`${dash} ${circumference}`}
                        strokeDashoffset={offset}
                        transform={`rotate(-90 ${cx} ${cy})`}
                      >
                        <title>{`${item.label}: ${item.value}`}</title>
                      </circle>
                    );
                  });
                })()
              )}
              <text
                x={110}
                y={106}
                textAnchor="middle"
                className="fill-current text-textPrimary text-base font-bold"
              >
                {Math.round(totalValue * 100) / 100}
              </text>
              <text
                x={110}
                y={124}
                textAnchor="middle"
                className="fill-current text-textMuted text-[10px]"
              >
                {metric === 'count' ? 'Total items' : metric.toUpperCase()}
              </text>
            </svg>

            <div className="space-y-2 min-w-[180px]">
              {series.map((item) => {
                const pct =
                  totalValue > 0
                    ? Math.round((item.value / totalValue) * 1000) / 10
                    : 0;
                return (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-4 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        style={{ backgroundColor: item.color }}
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                      />
                      <span className="text-textPrimary truncate">
                        {item.label}
                      </span>
                    </div>
                    <span className="font-mono text-textSecondary shrink-0">
                      {item.value} ({pct}%)
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="w-full max-h-[320px]"
            aria-label={`Database ${chartType} chart`}
          >
            {/* Horizontal Y Gridlines */}
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const y = padTop + plotH * (1 - t);
              const tickVal = Math.round(maxValue * t * 10) / 10;
              return (
                <g key={t}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={svgWidth - padRight}
                    y2={y}
                    stroke="currentColor"
                    className="text-borderSubtle"
                    strokeDasharray={t === 0 ? undefined : '3 3'}
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-current text-textMuted text-[10px] font-mono"
                  >
                    {tickVal}
                  </text>
                </g>
              );
            })}

            {chartType === 'bar' &&
              series.map((item, idx) => {
                const slotW = plotW / series.length;
                const barW = Math.min(56, Math.max(18, slotW * 0.56));
                const x = padLeft + idx * slotW + (slotW - barW) / 2;
                const barH = (item.value / maxValue) * plotH;
                const y = padTop + plotH - barH;
                return (
                  <g key={item.key}>
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={Math.max(2, barH)}
                      rx={4}
                      fill={item.color}
                    >
                      <title>{`${item.label}: ${item.value}`}</title>
                    </rect>
                    <text
                      x={x + barW / 2}
                      y={y - 6}
                      textAnchor="middle"
                      className="fill-current text-textSecondary text-[10px] font-mono"
                    >
                      {item.value}
                    </text>
                    <text
                      x={x + barW / 2}
                      y={padTop + plotH + 18}
                      textAnchor="middle"
                      className="fill-current text-textSecondary text-[10px]"
                    >
                      {item.label.length > 14
                        ? `${item.label.slice(0, 13)}…`
                        : item.label}
                    </text>
                  </g>
                );
              })}

            {chartType === 'line' &&
              (() => {
                const pts = series.map((item, idx) => {
                  const slotW = plotW / series.length;
                  const cx = padLeft + idx * slotW + slotW / 2;
                  const cy = padTop + plotH - (item.value / maxValue) * plotH;
                  return { ...item, cx, cy };
                });
                const polylinePoints = pts
                  .map((p) => `${p.cx},${p.cy}`)
                  .join(' ');
                return (
                  <g>
                    {pts.length > 1 && (
                      <polyline
                        fill="none"
                        stroke="#2383E2"
                        strokeWidth={2.5}
                        points={polylinePoints}
                      />
                    )}
                    {pts.map((p) => (
                      <g key={p.key}>
                        <circle cx={p.cx} cy={p.cy} r={4.5} fill="#2383E2">
                          <title>{`${p.label}: ${p.value}`}</title>
                        </circle>
                        <text
                          x={p.cx}
                          y={p.cy - 9}
                          textAnchor="middle"
                          className="fill-current text-textSecondary text-[10px] font-mono"
                        >
                          {p.value}
                        </text>
                        <text
                          x={p.cx}
                          y={padTop + plotH + 18}
                          textAnchor="middle"
                          className="fill-current text-textSecondary text-[10px]"
                        >
                          {p.label.length > 14
                            ? `${p.label.slice(0, 13)}…`
                            : p.label}
                        </text>
                      </g>
                    ))}
                  </g>
                );
              })()}
          </svg>
        )}
      </div>
    </div>
  );
};
