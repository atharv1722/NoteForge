import type {
  DatabaseCellValue,
  DatabaseData,
  DatabaseFilterOperator,
  DatabaseFilterRule,
  DatabasePropertySchema,
  DatabasePropertyType,
  DatabaseRow,
  DatabaseSelectOption,
  DatabaseSortRule,
  DatabaseViewConfig,
  NotionColorId,
} from '../../shared/types';

export function makeDbId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(16).slice(2, 6)}`;
}

export const PROPERTY_TYPE_LABELS: Record<DatabasePropertyType, string> = {
  title: 'Title',
  text: 'Text',
  number: 'Number',
  select: 'Select',
  multi_select: 'Multi-select',
  status: 'Status',
  date: 'Date',
  checkbox: 'Checkbox',
  url: 'URL',
  relation: 'Relation',
  rollup: 'Rollup',
  formula: 'Formula',
};

export const OPTION_COLORS: NotionColorId[] = [
  'gray',
  'blue',
  'green',
  'yellow',
  'orange',
  'red',
  'purple',
  'pink',
  'brown',
];

export function createDefaultDatabaseData(): DatabaseData {
  const propTitle: DatabasePropertySchema = {
    id: 'prop_title',
    name: 'Name',
    type: 'title',
    width: 240,
  };
  const propStatus: DatabasePropertySchema = {
    id: 'prop_status',
    name: 'Status',
    type: 'status',
    width: 140,
    options: [
      { id: 'st_todo', label: 'Not started', color: 'gray' },
      { id: 'st_prog', label: 'In progress', color: 'blue' },
      { id: 'st_done', label: 'Done', color: 'green' },
    ],
  };
  const propPriority: DatabasePropertySchema = {
    id: 'prop_priority',
    name: 'Priority',
    type: 'select',
    width: 120,
    options: [
      { id: 'pr_low', label: 'Low', color: 'gray' },
      { id: 'pr_med', label: 'Medium', color: 'yellow' },
      { id: 'pr_high', label: 'High', color: 'red' },
    ],
  };
  const propScore: DatabasePropertySchema = {
    id: 'prop_score',
    name: 'Score',
    type: 'number',
    width: 100,
  };
  const propDone: DatabasePropertySchema = {
    id: 'prop_done',
    name: 'Done',
    type: 'checkbox',
    width: 84,
  };
  const propDate: DatabasePropertySchema = {
    id: 'prop_date',
    name: 'Date',
    type: 'date',
    width: 130,
  };

  const properties = [
    propTitle,
    propStatus,
    propPriority,
    propScore,
    propDone,
    propDate,
  ];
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

  const boardView: DatabaseViewConfig = {
    id: 'view_board',
    name: 'Board',
    type: 'board',
    filterCombinator: 'and',
    filters: [],
    sorts: [],
    groupByPropertyId: propStatus.id,
    visiblePropertyIds: [propTitle.id, propPriority.id, propDate.id],
  };

  const now = new Date().toISOString();
  const initialRow: DatabaseRow = {
    id: makeDbId('row'),
    values: {
      [propTitle.id]: '',
      [propStatus.id]: 'Not started',
      [propPriority.id]: null,
      [propScore.id]: null,
      [propDone.id]: false,
      [propDate.id]: '',
    },
    bodyContent: { type: 'doc', content: [{ type: 'paragraph' }] },
    coverColor: 'blue',
    createdAt: now,
    updatedAt: now,
  };

  return {
    properties,
    rows: [initialRow],
    views: [tableView, boardView],
    activeViewId: tableView.id,
  };
}

export function createEmptyRow(
  properties: DatabasePropertySchema[],
  overrides: Record<string, DatabaseCellValue> = {}
): DatabaseRow {
  const now = new Date().toISOString();
  const values: Record<string, DatabaseCellValue> = {};
  for (const prop of properties) {
    if (prop.type === 'checkbox') values[prop.id] = false;
    else if (prop.type === 'multi_select' || prop.type === 'relation') values[prop.id] = [];
    else if (prop.type === 'number' || prop.type === 'rollup' || prop.type === 'formula')
      values[prop.id] = null;
    else if (prop.type === 'status') values[prop.id] = prop.options?.[0]?.label ?? '';
    else values[prop.id] = '';
  }
  return {
    id: makeDbId('row'),
    values: { ...values, ...overrides },
    bodyContent: { type: 'doc', content: [{ type: 'paragraph' }] },
    coverColor: OPTION_COLORS[Math.floor(Math.random() * OPTION_COLORS.length)],
    createdAt: now,
    updatedAt: now,
  };
}

export function getTitleProperty(
  properties: DatabasePropertySchema[]
): DatabasePropertySchema {
  return (
    properties.find((p) => p.type === 'title') ??
    properties[0] ?? { id: 'prop_title', name: 'Name', type: 'title' }
  );
}

export function getRowTitle(
  row: DatabaseRow,
  properties: DatabasePropertySchema[]
): string {
  const titleProp = getTitleProperty(properties);
  const val = row.values[titleProp.id];
  return typeof val === 'string' && val.trim() ? val.trim() : 'Untitled';
}

export function getOptionForValue(
  prop: DatabasePropertySchema,
  label: string
): DatabaseSelectOption | undefined {
  return (prop.options ?? []).find(
    (o) => o.label.toLowerCase() === label.toLowerCase()
  );
}

export function getOperatorsForPropertyType(
  type: DatabasePropertyType
): Array<{ value: DatabaseFilterOperator; label: string }> {
  switch (type) {
    case 'checkbox':
      return [
        { value: 'is_checked', label: 'is checked' },
        { value: 'is_unchecked', label: 'is unchecked' },
      ];
    case 'number':
    case 'rollup':
    case 'formula':
      return [
        { value: 'equals', label: '=' },
        { value: 'not_equals', label: '≠' },
        { value: 'gt', label: '>' },
        { value: 'lt', label: '<' },
        { value: 'contains', label: 'contains' },
        { value: 'is_empty', label: 'is empty' },
        { value: 'is_not_empty', label: 'is not empty' },
      ];
    case 'relation':
      return [
        { value: 'contains', label: 'contains' },
        { value: 'not_contains', label: 'does not contain' },
        { value: 'is_empty', label: 'is empty' },
        { value: 'is_not_empty', label: 'is not empty' },
      ];
    case 'select':
    case 'status':
      return [
        { value: 'equals', label: 'is' },
        { value: 'not_equals', label: 'is not' },
        { value: 'is_empty', label: 'is empty' },
        { value: 'is_not_empty', label: 'is not empty' },
      ];
    default:
      return [
        { value: 'contains', label: 'contains' },
        { value: 'not_contains', label: 'does not contain' },
        { value: 'equals', label: 'is' },
        { value: 'not_equals', label: 'is not' },
        { value: 'is_empty', label: 'is empty' },
        { value: 'is_not_empty', label: 'is not empty' },
      ];
  }
}

export type CellValueResolver = (
  row: DatabaseRow,
  prop: DatabasePropertySchema
) => DatabaseCellValue;

export function evaluateFilterRule(
  row: DatabaseRow,
  rule: DatabaseFilterRule,
  prop: DatabasePropertySchema | undefined,
  resolveValue?: CellValueResolver
): boolean {
  if (!prop) return true;
  const raw = resolveValue ? resolveValue(row, prop) : row.values[rule.propertyId];
  const isNumericLike =
    prop.type === 'number' ||
    ((prop.type === 'rollup' || prop.type === 'formula') &&
      typeof raw === 'number');
  const strVal = Array.isArray(raw)
    ? raw.join(', ')
    : raw === null || raw === undefined
    ? ''
    : String(raw);
  const normVal = strVal.trim().toLowerCase();
  const target = (rule.value ?? '').trim().toLowerCase();

  switch (rule.operator) {
    case 'is_checked':
      return Boolean(raw) === true;
    case 'is_unchecked':
      return Boolean(raw) === false;
    case 'is_empty':
      return Array.isArray(raw) ? raw.length === 0 : normVal === '';
    case 'is_not_empty':
      return Array.isArray(raw) ? raw.length > 0 : normVal !== '';
    case 'equals':
      if (isNumericLike) {
        const a = Number(raw);
        const b = Number(rule.value);
        return Number.isFinite(a) && Number.isFinite(b) && a === b;
      }
      if (Array.isArray(raw)) {
        return raw.some((v) => v.toLowerCase() === target);
      }
      return normVal === target;
    case 'not_equals':
      if (isNumericLike) {
        const a = Number(raw);
        const b = Number(rule.value);
        return !Number.isFinite(a) || !Number.isFinite(b) || a !== b;
      }
      if (Array.isArray(raw)) {
        return !raw.some((v) => v.toLowerCase() === target);
      }
      return normVal !== target;
    case 'gt': {
      const a = Number(raw);
      const b = Number(rule.value);
      return Number.isFinite(a) && Number.isFinite(b) && a > b;
    }
    case 'lt': {
      const a = Number(raw);
      const b = Number(rule.value);
      return Number.isFinite(a) && Number.isFinite(b) && a < b;
    }
    case 'not_contains':
      return target ? !normVal.includes(target) : true;
    case 'contains':
    default:
      return target ? normVal.includes(target) : true;
  }
}

export function applyViewFiltersAndSorts(
  rows: DatabaseRow[],
  properties: DatabasePropertySchema[],
  view: DatabaseViewConfig,
  resolveValue?: CellValueResolver
): DatabaseRow[] {
  const propMap = new Map(properties.map((p) => [p.id, p]));

  // 1. Filter
  let filtered = rows;
  if (view.filters.length > 0) {
    filtered = rows.filter((row) => {
      if (view.filterCombinator === 'or') {
        return view.filters.some((rule) =>
          evaluateFilterRule(row, rule, propMap.get(rule.propertyId), resolveValue)
        );
      }
      return view.filters.every((rule) =>
        evaluateFilterRule(row, rule, propMap.get(rule.propertyId), resolveValue)
      );
    });
  }

  // 2. Sort
  if (view.sorts.length === 0) return filtered;
  return [...filtered].sort((a, b) => {
    for (const sort of view.sorts) {
      const prop = propMap.get(sort.propertyId);
      const va =
        prop && resolveValue ? resolveValue(a, prop) : a.values[sort.propertyId];
      const vb =
        prop && resolveValue ? resolveValue(b, prop) : b.values[sort.propertyId];
      const dir = sort.direction === 'desc' ? -1 : 1;

      if (prop?.type === 'number' || (typeof va === 'number' || typeof vb === 'number')) {
        const na = va === null || va === '' || va === undefined ? -Infinity : Number(va);
        const nb = vb === null || vb === '' || vb === undefined ? -Infinity : Number(vb);
        if (na !== nb) return (na - nb) * dir;
      } else if (prop?.type === 'checkbox' || typeof va === 'boolean' || typeof vb === 'boolean') {
        const ba = va ? 1 : 0;
        const bb = vb ? 1 : 0;
        if (ba !== bb) return (ba - bb) * dir;
      } else {
        const sa = Array.isArray(va) ? va.join(', ') : String(va ?? '');
        const sb = Array.isArray(vb) ? vb.join(', ') : String(vb ?? '');
        const cmp = sa.localeCompare(sb, undefined, { numeric: true, sensitivity: 'base' });
        if (cmp !== 0) return cmp * dir;
      }
    }
    return 0;
  });
}

export interface DatabaseRowGroup {
  key: string;
  label: string;
  color: NotionColorId;
  rows: DatabaseRow[];
}

export function groupRowsByProperty(
  rows: DatabaseRow[],
  prop: DatabasePropertySchema | undefined
): DatabaseRowGroup[] {
  if (!prop) {
    return [{ key: '__all__', label: 'All', color: 'gray', rows }];
  }

  const groups = new Map<string, DatabaseRowGroup>();

  // Pre-seed options for select / status so empty Kanban columns still appear!
  if (prop.type === 'select' || prop.type === 'status') {
    for (const opt of prop.options ?? []) {
      groups.set(opt.label, {
        key: opt.label,
        label: opt.label,
        color: opt.color,
        rows: [],
      });
    }
  } else if (prop.type === 'checkbox') {
    groups.set('true', { key: 'true', label: 'Checked', color: 'green', rows: [] });
    groups.set('false', { key: 'false', label: 'Unchecked', color: 'gray', rows: [] });
  }

  for (const row of rows) {
    const raw = row.values[prop.id];
    let key = '';
    if (prop.type === 'checkbox') {
      key = raw ? 'true' : 'false';
    } else if (Array.isArray(raw)) {
      key = raw[0] ?? '';
    } else {
      key = String(raw ?? '').trim();
    }

    const groupKey = key || '__empty__';
    const existing = groups.get(groupKey);
    if (existing) {
      existing.rows.push(row);
    } else {
      const opt = key ? getOptionForValue(prop, key) : undefined;
      groups.set(groupKey, {
        key: groupKey,
        label: key || `No ${prop.name}`,
        color: opt?.color ?? 'gray',
        rows: [row],
      });
    }
  }

  // Keep empty unassigned column only if it actually has rows
  const result = Array.from(groups.values());
  return result.filter((g) => g.key !== '__empty__' || g.rows.length > 0);
}
