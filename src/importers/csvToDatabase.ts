import type {
  DatabaseCellValue,
  DatabaseData,
  DatabasePropertySchema,
  DatabasePropertyType,
  DatabaseRow,
  DatabaseViewConfig,
} from '../../shared/types';
import { makeDbId, OPTION_COLORS } from '../database/databaseHelpers';
import { parseCsvRows } from './markdownToProseMirror';

function isBooleanToken(val: string): boolean {
  return /^(true|false|yes|no|✓|✗)$/i.test(val.trim());
}

function isNumberToken(val: string): boolean {
  const clean = val.trim().replace(/[$,%\s]/g, '');
  return clean.length > 0 && Number.isFinite(Number(clean));
}

function isDateToken(val: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
}

function isUrlToken(val: string): boolean {
  return /^https?:\/\/\S+$/i.test(val.trim());
}

function inferColumnType(values: string[], colIndex: number): DatabasePropertyType {
  if (colIndex === 0) return 'title';
  const nonEmpty = values.map((v) => v.trim()).filter(Boolean);
  if (nonEmpty.length === 0) return 'text';

  if (nonEmpty.every(isBooleanToken)) return 'checkbox';
  if (nonEmpty.every(isNumberToken)) return 'number';
  if (nonEmpty.every(isDateToken)) return 'date';
  if (nonEmpty.every(isUrlToken)) return 'url';

  const unique = new Set(nonEmpty.map((v) => v.toLowerCase()));
  // Low cardinality categorical column -> select
  if (
    nonEmpty.length >= 2 &&
    unique.size <= Math.min(8, Math.ceil(nonEmpty.length * 0.75)) &&
    nonEmpty.every((v) => v.length <= 32)
  ) {
    return 'select';
  }

  return 'text';
}

/**
 * Converts CSV text into a structured NoteForge DatabaseData with auto-inferred
 * column types (`title`, `number`, `checkbox`, `select`, `date`, `url`, `text`).
 */
export function csvToDatabaseData(csvText: string): DatabaseData {
  const matrix = parseCsvRows(csvText);
  if (matrix.length === 0) {
    const titleProp: DatabasePropertySchema = {
      id: 'prop_title',
      name: 'Name',
      type: 'title',
      width: 240,
    };
    const tableView: DatabaseViewConfig = {
      id: 'view_table',
      name: 'Table',
      type: 'table',
      filterCombinator: 'and',
      filters: [],
      sorts: [],
      groupByPropertyId: null,
      visiblePropertyIds: [titleProp.id],
    };
    return {
      properties: [titleProp],
      rows: [],
      views: [tableView],
      activeViewId: tableView.id,
    };
  }

  const headers = matrix[0];
  const dataRows = matrix.slice(1);
  const colCount = Math.max(headers.length, ...dataRows.map((r) => r.length), 1);

  const properties: DatabasePropertySchema[] = [];
  for (let c = 0; c < colCount; c++) {
    const colName = headers[c]?.trim() || (c === 0 ? 'Name' : `Column ${c + 1}`);
    const colVals = dataRows.map((r) => r[c] ?? '');
    const inferredType = inferColumnType(colVals, c);

    const prop: DatabasePropertySchema = {
      id: c === 0 ? 'prop_title' : makeDbId('prop'),
      name: colName,
      type: inferredType,
      width:
        c === 0
          ? 240
          : inferredType === 'checkbox'
          ? 90
          : inferredType === 'number'
          ? 110
          : 150,
    };

    if (inferredType === 'select') {
      const seen = new Map<string, string>();
      for (const v of colVals) {
        const clean = v.trim();
        if (clean && !seen.has(clean.toLowerCase())) {
          seen.set(clean.toLowerCase(), clean);
        }
      }
      prop.options = Array.from(seen.values()).map((label, idx) => ({
        id: makeDbId('opt'),
        label,
        color: OPTION_COLORS[idx % OPTION_COLORS.length],
      }));
    }

    properties.push(prop);
  }

  const now = new Date().toISOString();
  const rows: DatabaseRow[] = dataRows.map((rawRow, rIdx) => {
    const values: Record<string, DatabaseCellValue> = {};
    properties.forEach((prop, cIdx) => {
      const raw = (rawRow[cIdx] ?? '').trim();
      if (prop.type === 'checkbox') {
        values[prop.id] = /^(true|yes|✓)$/i.test(raw);
      } else if (prop.type === 'number') {
        const cleaned = raw.replace(/[$,%\s]/g, '');
        values[prop.id] = cleaned && Number.isFinite(Number(cleaned)) ? Number(cleaned) : null;
      } else {
        values[prop.id] = raw;
      }
    });
    return {
      id: makeDbId('row'),
      values,
      bodyContent: { type: 'doc', content: [{ type: 'paragraph' }] },
      coverColor: OPTION_COLORS[rIdx % OPTION_COLORS.length],
      createdAt: now,
      updatedAt: now,
    };
  });

  const allPropIds = properties.map((p) => p.id);
  const tableView: DatabaseViewConfig = {
    id: 'view_table',
    name: 'Table',
    type: 'table',
    filterCombinator: 'and',
    filters: [],
    sorts: [],
    groupByPropertyId: null,
    visiblePropertyIds: allPropIds,
  };

  const views: DatabaseViewConfig[] = [tableView];
  const selectProp = properties.find((p) => p.type === 'select');
  if (selectProp) {
    views.push({
      id: 'view_board',
      name: 'Board',
      type: 'board',
      filterCombinator: 'and',
      filters: [],
      sorts: [],
      groupByPropertyId: selectProp.id,
      visiblePropertyIds: allPropIds.slice(0, 4),
    });
  }

  return {
    properties,
    rows,
    views,
    activeViewId: tableView.id,
  };
}
