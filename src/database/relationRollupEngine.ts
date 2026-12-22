import type {
  DatabaseCellValue,
  DatabaseData,
  DatabasePropertySchema,
  DatabaseRow,
  RollupAggregation,
} from '../../shared/types';
import type { DatabaseRegistryEntry } from './databaseStore';
import { getRowTitle, makeDbId } from './databaseHelpers';

export const ROLLUP_AGGREGATION_LABELS: Record<RollupAggregation, string> = {
  count: 'Count all',
  sum: 'Sum',
  avg: 'Average',
  min: 'Min',
  max: 'Max',
  percent_checked: 'Percent checked',
  unique_values: 'Show unique values',
};

export function resolveTargetDatabase(
  targetPageId: string | undefined,
  currentPageId: string | undefined,
  currentDb: DatabaseData,
  registry?: Map<string, DatabaseRegistryEntry>
): DatabaseData | null {
  if (!targetPageId) return null;
  if (currentPageId && targetPageId === currentPageId) {
    return currentDb;
  }
  return registry?.get(targetPageId)?.database ?? null;
}

/**
 * Ensures a reciprocal `relation` column exists on the target database when `twoWay` is enabled.
 * Works cleanly for both cross-database relations and self-relations.
 */
export function ensureTwoWayReciprocalProperty(params: {
  sourcePageId: string;
  sourceTitle: string;
  sourceDb: DatabaseData;
  relationPropertyId: string;
  targetPageId: string;
  targetDb: DatabaseData;
  desiredReciprocalName?: string;
}): {
  updatedSourceDb: DatabaseData;
  updatedTargetDb: DatabaseData;
  reciprocalPropertyId: string;
} {
  const {
    sourcePageId,
    sourceTitle,
    sourceDb,
    relationPropertyId,
    targetPageId,
    targetDb,
    desiredReciprocalName,
  } = params;

  const isSelf = sourcePageId === targetPageId;
  const workingTargetDb = isSelf ? sourceDb : targetDb;
  const relProp = sourceDb.properties.find((p) => p.id === relationPropertyId);
  const existingRecipId = relProp?.relationConfig?.reciprocalPropertyId;

  const recipName =
    desiredReciprocalName?.trim() ||
    relProp?.relationConfig?.reciprocalPropertyName?.trim() ||
    `Related ${sourceTitle?.trim() || 'Items'}`;

  let recipProp = existingRecipId
    ? workingTargetDb.properties.find(
        (p) => p.id === existingRecipId && p.id !== relationPropertyId
      )
    : undefined;

  let nextTargetProps = [...workingTargetDb.properties];
  let nextTargetViews = workingTargetDb.views;

  if (!recipProp) {
    const newRecipId = makeDbId('prop_rel');
    recipProp = {
      id: newRecipId,
      name: recipName,
      type: 'relation',
      width: 170,
      relationConfig: {
        targetPageId: sourcePageId,
        twoWay: true,
        reciprocalPropertyId: relationPropertyId,
        reciprocalPropertyName: relProp?.name ?? 'Relation',
      },
    };
    nextTargetProps.push(recipProp);
    nextTargetViews = workingTargetDb.views.map((v) => ({
      ...v,
      visiblePropertyIds: v.visiblePropertyIds.includes(newRecipId)
        ? v.visiblePropertyIds
        : [...v.visiblePropertyIds, newRecipId],
    }));
  } else {
    nextTargetProps = nextTargetProps.map((p) =>
      p.id === recipProp!.id
        ? {
            ...p,
            name: desiredReciprocalName?.trim() ? recipName : p.name,
            type: 'relation',
            relationConfig: {
              targetPageId: sourcePageId,
              twoWay: true,
              reciprocalPropertyId: relationPropertyId,
              reciprocalPropertyName: relProp?.name ?? 'Relation',
            },
          }
        : p
    );
  }

  const reciprocalPropertyId = recipProp.id;

  // Backfill reciprocal links from existing rows on sourceDb -> targetDb
  const sourceRows = sourceDb.rows;
  const linkMap = new Map<string, Set<string>>();
  for (const sRow of sourceRows) {
    const linked = Array.isArray(sRow.values[relationPropertyId])
      ? (sRow.values[relationPropertyId] as string[])
      : [];
    for (const targetRowId of linked) {
      if (!linkMap.has(targetRowId)) linkMap.set(targetRowId, new Set());
      linkMap.get(targetRowId)!.add(sRow.id);
    }
  }

  const syncRows = (rows: DatabaseRow[]): DatabaseRow[] =>
    rows.map((tRow) => {
      const incoming = linkMap.get(tRow.id);
      const existingArr = Array.isArray(tRow.values[reciprocalPropertyId])
        ? (tRow.values[reciprocalPropertyId] as string[])
        : [];
      const merged = Array.from(
        new Set([...existingArr, ...(incoming ? Array.from(incoming) : [])])
      );
      return {
        ...tRow,
        values: {
          ...tRow.values,
          [reciprocalPropertyId]: merged,
        },
      };
    });

  if (isSelf) {
    const updatedProps = nextTargetProps.map((p) =>
      p.id === relationPropertyId
        ? {
            ...p,
            relationConfig: {
              targetPageId,
              twoWay: true,
              reciprocalPropertyId,
              reciprocalPropertyName: recipProp!.name,
            },
          }
        : p
    );
    const unified: DatabaseData = {
      ...sourceDb,
      properties: updatedProps,
      rows: syncRows(sourceDb.rows),
      views: nextTargetViews,
    };
    return {
      updatedSourceDb: unified,
      updatedTargetDb: unified,
      reciprocalPropertyId,
    };
  }

  const updatedSourceDb: DatabaseData = {
    ...sourceDb,
    properties: sourceDb.properties.map((p) =>
      p.id === relationPropertyId
        ? {
            ...p,
            relationConfig: {
              targetPageId,
              twoWay: true,
              reciprocalPropertyId,
              reciprocalPropertyName: recipProp!.name,
            },
          }
        : p
    ),
  };

  const updatedTargetDb: DatabaseData = {
    ...workingTargetDb,
    properties: nextTargetProps,
    rows: syncRows(workingTargetDb.rows),
    views: nextTargetViews,
  };

  return { updatedSourceDb, updatedTargetDb, reciprocalPropertyId };
}

/**
 * Applies a relation cell edit on `sourceDb` and mirrors reciprocal links on `targetDb` when `twoWay` is enabled.
 */
export function applyRelationCellChange(params: {
  sourcePageId: string;
  sourceDb: DatabaseData;
  rowId: string;
  relationProp: DatabasePropertySchema;
  nextLinkedRowIds: string[];
  targetDb: DatabaseData | null;
}): {
  updatedSourceDb: DatabaseData;
  updatedTargetPageId: string | null;
  updatedTargetDb: DatabaseData | null;
} {
  const {
    sourcePageId,
    sourceDb,
    rowId,
    relationProp,
    nextLinkedRowIds,
    targetDb,
  } = params;
  const now = new Date().toISOString();
  const cleanNext = Array.from(new Set(nextLinkedRowIds.filter(Boolean)));

  const updatedSourceRows = sourceDb.rows.map((r) =>
    r.id === rowId
      ? {
          ...r,
          values: { ...r.values, [relationProp.id]: cleanNext },
          updatedAt: now,
        }
      : r
  );

  const cfg = relationProp.relationConfig;
  if (
    !cfg?.twoWay ||
    !cfg.targetPageId ||
    !cfg.reciprocalPropertyId ||
    !targetDb
  ) {
    return {
      updatedSourceDb: { ...sourceDb, rows: updatedSourceRows },
      updatedTargetPageId: null,
      updatedTargetDb: null,
    };
  }

  const recipPropId = cfg.reciprocalPropertyId;
  const isSelf = cfg.targetPageId === sourcePageId;
  const nextSet = new Set(cleanNext);

  const mirrorRows = (rows: DatabaseRow[]): DatabaseRow[] =>
    rows.map((tRow) => {
      const curr = Array.isArray(tRow.values[recipPropId])
        ? (tRow.values[recipPropId] as string[])
        : [];
      const hasSource = curr.includes(rowId);
      const shouldHaveSource = nextSet.has(tRow.id);

      if (shouldHaveSource && !hasSource) {
        return {
          ...tRow,
          values: { ...tRow.values, [recipPropId]: [...curr, rowId] },
          updatedAt: now,
        };
      }
      if (!shouldHaveSource && hasSource) {
        return {
          ...tRow,
          values: {
            ...tRow.values,
            [recipPropId]: curr.filter((id) => id !== rowId),
          },
          updatedAt: now,
        };
      }
      return tRow;
    });

  if (isSelf) {
    const selfMirrored: DatabaseData = {
      ...sourceDb,
      rows: mirrorRows(updatedSourceRows),
    };
    return {
      updatedSourceDb: selfMirrored,
      updatedTargetPageId: null,
      updatedTargetDb: null,
    };
  }

  return {
    updatedSourceDb: { ...sourceDb, rows: updatedSourceRows },
    updatedTargetPageId: cfg.targetPageId,
    updatedTargetDb: {
      ...targetDb,
      rows: mirrorRows(targetDb.rows),
    },
  };
}

/**
 * Resolves linked rows for a `relation` property on `row`.
 */
export function getLinkedRowsForRelation(params: {
  row: DatabaseRow;
  relationProp: DatabasePropertySchema;
  currentPageId?: string;
  currentDb: DatabaseData;
  registry?: Map<string, DatabaseRegistryEntry>;
}): { targetDb: DatabaseData | null; linkedRows: DatabaseRow[] } {
  const { row, relationProp, currentPageId, currentDb, registry } = params;
  const targetDb = resolveTargetDatabase(
    relationProp.relationConfig?.targetPageId,
    currentPageId,
    currentDb,
    registry
  );
  if (!targetDb) {
    return { targetDb: null, linkedRows: [] };
  }
  const rawIds = row.values[relationProp.id];
  const ids = Array.isArray(rawIds) ? rawIds : [];
  const rowMap = new Map(targetDb.rows.map((r) => [r.id, r]));
  const linkedRows = ids
    .map((id) => rowMap.get(id))
    .filter((r): r is DatabaseRow => Boolean(r));
  return { targetDb, linkedRows };
}

/**
 * Computes a live `rollup` value for `row`.
 */
export function computeRollupValue(params: {
  row: DatabaseRow;
  rollupProp: DatabasePropertySchema;
  currentPageId?: string;
  currentDb: DatabaseData;
  registry?: Map<string, DatabaseRegistryEntry>;
}): DatabaseCellValue {
  const { row, rollupProp, currentPageId, currentDb, registry } = params;
  const cfg = rollupProp.rollupConfig;
  if (!cfg || !cfg.relationPropertyId) return null;

  const relationProp = currentDb.properties.find(
    (p) => p.id === cfg.relationPropertyId && p.type === 'relation'
  );
  if (!relationProp) return null;

  const { targetDb, linkedRows } = getLinkedRowsForRelation({
    row,
    relationProp,
    currentPageId,
    currentDb,
    registry,
  });
  if (!targetDb) return null;

  const aggregation: RollupAggregation = cfg.aggregation ?? 'count';
  if (aggregation === 'count') {
    return linkedRows.length;
  }

  const targetProp =
    targetDb.properties.find((p) => p.id === cfg.targetPropertyId) ??
    targetDb.properties[0];
  if (!targetProp) return null;

  if (aggregation === 'percent_checked') {
    if (linkedRows.length === 0) return 0;
    const checkedCount = linkedRows.filter((r) => {
      const v = r.values[targetProp.id];
      if (targetProp.type === 'checkbox') return Boolean(v) === true;
      if (Array.isArray(v)) return v.length > 0;
      return v !== null && v !== undefined && String(v).trim() !== '';
    }).length;
    return Math.round((checkedCount / linkedRows.length) * 1000) / 10;
  }

  if (aggregation === 'unique_values') {
    const seen = new Set<string>();
    const unique: string[] = [];
    for (const r of linkedRows) {
      const v = r.values[targetProp.id];
      if (Array.isArray(v)) {
        for (const item of v) {
          const s = String(item ?? '').trim();
          if (s && !seen.has(s)) {
            seen.add(s);
            unique.push(s);
          }
        }
      } else if (targetProp.type === 'title') {
        const t = getRowTitle(r, targetDb.properties);
        if (t && !seen.has(t)) {
          seen.add(t);
          unique.push(t);
        }
      } else if (v !== null && v !== undefined && String(v).trim() !== '') {
        const s = String(v).trim();
        if (!seen.has(s)) {
          seen.add(s);
          unique.push(s);
        }
      }
    }
    return unique;
  }

  // Numeric aggregations: sum, avg, min, max
  const nums: number[] = [];
  for (const r of linkedRows) {
    const v = r.values[targetProp.id];
    if (v === null || v === undefined || v === '') continue;
    const n = typeof v === 'boolean' ? (v ? 1 : 0) : Number(v);
    if (Number.isFinite(n)) {
      nums.push(n);
    }
  }

  if (aggregation === 'sum') {
    const total = nums.reduce((acc, n) => acc + n, 0);
    return Math.round(total * 10000) / 10000;
  }

  if (nums.length === 0) return null;

  if (aggregation === 'avg') {
    const avg = nums.reduce((acc, n) => acc + n, 0) / nums.length;
    return Math.round(avg * 100) / 100;
  }
  if (aggregation === 'min') {
    return Math.min(...nums);
  }
  if (aggregation === 'max') {
    return Math.max(...nums);
  }

  return null;
}
