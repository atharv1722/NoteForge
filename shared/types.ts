export type ThemeId = 'dark' | 'light' | 'oled';
export type PageFontStyle = 'sans' | 'serif' | 'mono';

export type NotionColorId =
  | 'default'
  | 'gray'
  | 'brown'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'blue'
  | 'purple'
  | 'pink'
  | 'red';

export type CoverType = 'none' | 'gradient' | 'solid' | 'image';

export interface PageCover {
  type: CoverType;
  value: string;
  focalY: number; // 0 to 100 vertical focal point percentage
}

export interface PagePreferences {
  font: PageFontStyle;
  smallText: boolean;
  fullWidth: boolean;
  locked: boolean;
  verified: boolean;
  verifiedAt?: string | null;
  spellcheck?: boolean;
}

export const DEFAULT_PAGE_PREFERENCES: PagePreferences = {
  font: 'sans',
  smallText: false,
  fullWidth: false,
  locked: false,
  verified: false,
  verifiedAt: null,
  spellcheck: true,
};

export interface ProseMirrorMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface ProseMirrorNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: ProseMirrorNode[];
  marks?: ProseMirrorMark[];
  text?: string;
}

export type DatabasePropertyType =
  | 'title'
  | 'text'
  | 'number'
  | 'select'
  | 'multi_select'
  | 'date'
  | 'checkbox'
  | 'url'
  | 'status'
  | 'relation'
  | 'rollup'
  | 'formula';

export type RollupAggregation =
  | 'count'
  | 'sum'
  | 'avg'
  | 'min'
  | 'max'
  | 'percent_checked'
  | 'unique_values';

export interface DatabaseRelationConfig {
  targetPageId: string;
  twoWay?: boolean;
  reciprocalPropertyId?: string | null;
  reciprocalPropertyName?: string;
}

export interface DatabaseRollupConfig {
  relationPropertyId: string;
  targetPropertyId: string;
  aggregation: RollupAggregation;
}

export interface DatabaseSelectOption {
  id: string;
  label: string;
  color: NotionColorId;
}

export interface DatabasePropertySchema {
  id: string;
  name: string;
  type: DatabasePropertyType;
  width?: number;
  options?: DatabaseSelectOption[];
  relationConfig?: DatabaseRelationConfig;
  rollupConfig?: DatabaseRollupConfig;
  formulaExpression?: string;
}

export type DatabaseCellValue = string | number | boolean | string[] | null;

export interface DatabaseRow {
  id: string;
  pageId?: string | null;
  values: Record<string, DatabaseCellValue>;
  bodyContent?: ProseMirrorNode;
  coverColor?: NotionColorId;
  createdAt: string;
  updatedAt: string;
}

export type DatabaseFilterOperator =
  | 'contains'
  | 'not_contains'
  | 'equals'
  | 'not_equals'
  | 'is_empty'
  | 'is_not_empty'
  | 'gt'
  | 'lt'
  | 'is_checked'
  | 'is_unchecked';

export interface DatabaseFilterRule {
  id: string;
  propertyId: string;
  operator: DatabaseFilterOperator;
  value: string;
}

export interface DatabaseSortRule {
  id: string;
  propertyId: string;
  direction: 'asc' | 'desc';
}

export type DatabaseViewType =
  | 'table'
  | 'board'
  | 'list'
  | 'gallery'
  | 'calendar'
  | 'timeline'
  | 'chart'
  | 'form';

export type TimelineZoomLevel = 'day' | 'week' | 'month';
export type DatabaseChartType = 'bar' | 'line' | 'pie';
export type DatabaseChartMetric = 'count' | 'sum' | 'avg';

export interface DatabaseViewConfig {
  id: string;
  name: string;
  type: DatabaseViewType;
  filterCombinator: 'and' | 'or';
  filters: DatabaseFilterRule[];
  sorts: DatabaseSortRule[];
  groupByPropertyId?: string | null;
  visiblePropertyIds: string[];
  datePropertyId?: string | null;
  endDatePropertyId?: string | null;
  timelineZoom?: TimelineZoomLevel;
  chartType?: DatabaseChartType;
  chartMetric?: DatabaseChartMetric;
  chartValuePropertyId?: string | null;
  formTitle?: string;
  formDescription?: string;
}

export interface DatabaseData {
  properties: DatabasePropertySchema[];
  rows: DatabaseRow[];
  views: DatabaseViewConfig[];
  activeViewId: string;
}

export interface TreeNodeMeta {
  id: string;
  parentId: string | null;
  pageType?: 'page' | 'database';
  title: string;
  icon: string;
  cover: PageCover;
  order: number;
  isFavorite?: boolean;
  lastOpenedAt?: string | null;
  prefs?: PagePreferences;
  createdAt: string;
  updatedAt: string;
  isTrashed: boolean;
  trashedAt?: string | null;
}

export interface WorkspaceTree {
  version: 1;
  updatedAt: string;
  nodes: TreeNodeMeta[];
}

export interface PlainTextIndex {
  title: string;
  headings: string[];
  codeBlocks: string[];
  mathFormulas: string[];
  bodyText: string;
  fullText: string;
}

export interface PageTemplate {
  id: string;
  name: string;
  description: string;
  icon: string;
  cover?: PageCover;
  content: ProseMirrorNode;
  createdAt: string;
  isBuiltIn?: boolean;
}

export interface PageCommentReply {
  id: string;
  text: string;
  createdAt: string;
}

export interface PageComment {
  id: string;
  text: string;
  createdAt: string;
  updatedAt?: string;
  resolved: boolean;
  replies: PageCommentReply[];
}

export interface PageHistorySnapshot {
  id: string;
  title: string;
  icon: string;
  content: ProseMirrorNode;
  wordCount: number;
  charCount: number;
  savedAt: string;
}

export type TimetableDay = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat';

export interface TimetableSlot {
  id: string;
  subject: string;
  room: string;
  teacher?: string;
  note?: string;
  day: TimetableDay;
  startTime: string; // HH:MM (24h)
  endTime: string;   // HH:MM (24h)
  color: NotionColorId;
  linkedPageId?: string | null;
}

export interface SubjectAttendance {
  present: number;
  absent: number;
  cancelled: number;
}

export interface TimetableData {
  slots: TimetableSlot[];
  attendance: Record<string, SubjectAttendance>;
}

export interface PageDocument {
  id: string;
  pageType?: 'page' | 'database';
  title: string;
  icon: string;
  cover: PageCover;
  prefs?: PagePreferences;
  content: ProseMirrorNode;
  database?: DatabaseData;
  plainTextIndex: PlainTextIndex;
  comments?: PageComment[];
  history?: PageHistorySnapshot[];
  createdAt: string;
  updatedAt: string;
}

export interface AssetUploadResponse {
  filename: string;
  url: string;
  originalName: string;
  mimeType: string;
  size: number;
}

export type SearchMatchCategory = 'title' | 'heading' | 'code' | 'math' | 'body';

export interface SearchResultItem {
  pageId: string;
  title: string;
  icon: string;
  breadcrumb: string[];
  matchType: SearchMatchCategory;
  snippet: string;
  updatedAt: string;
}

export type TabViewTarget = string; // pageId or '__HOME__' or '__NEW__'

export interface OpenTabState {
  id: string;
  target: TabViewTarget;
  history: TabViewTarget[];
  historyIndex: number;
  scrollTop: number;
}

export interface WorkspaceMeta {
  version: 1;
  name: string;
  icon: string;
  theme: ThemeId;
  defaultFont: PageFontStyle;
  sidebarCollapsed: boolean;
  openTabs: OpenTabState[];
  activeTabId: string | null;
  templates?: PageTemplate[];
  timetable?: TimetableData;
  updatedAt: string;
}

export interface WorkspaceSettings {
  theme: ThemeId;
  lastActivePageId: string | null;
}

export type StorageBackendMode = 'local-disk' | 'indexeddb';

export interface StorageStatus {
  mode: StorageBackendMode;
  label: 'Local Disk' | 'Browser IndexedDB';
  approxBytes: number;
  pageCount: number;
  assetCount: number;
}

export interface ExportedAssetRecord {
  filename: string;
  mimeType: string;
  size: number;
  base64: string;
}

export interface WorkspaceExportBundle {
  format: 'noteforge-workspace-v1';
  exportedAt: string;
  meta: WorkspaceMeta;
  tree: WorkspaceTree;
  pages: PageDocument[];
  assets: ExportedAssetRecord[];
}

export interface CoverPreset {
  id: string;
  name: string;
  kind: 'gradient' | 'solid';
  css: string;
}

export const COVER_PRESETS: CoverPreset[] = [
  {
    id: 'matte-graphite',
    name: 'Graphite',
    kind: 'gradient',
    css: 'linear-gradient(135deg, #242424 0%, #313130 50%, #1F1F1F 100%)',
  },
  {
    id: 'warm-stone',
    name: 'Warm Stone',
    kind: 'gradient',
    css: 'linear-gradient(135deg, #3A3530 0%, #524B44 100%)',
  },
  {
    id: 'dusk-slate',
    name: 'Dusk Slate',
    kind: 'gradient',
    css: 'linear-gradient(135deg, #222B35 0%, #334150 100%)',
  },
  {
    id: 'muted-sage',
    name: 'Muted Sage',
    kind: 'gradient',
    css: 'linear-gradient(135deg, #26322B 0%, #3A4D41 100%)',
  },
  {
    id: 'terracotta-clay',
    name: 'Terracotta',
    kind: 'gradient',
    css: 'linear-gradient(135deg, #432B24 0%, #613E34 100%)',
  },
  {
    id: 'sand-linen',
    name: 'Sand Linen',
    kind: 'gradient',
    css: 'linear-gradient(135deg, #E8E3DA 0%, #D5CEC2 100%)',
  },
  {
    id: 'mist-fog',
    name: 'Mist Fog',
    kind: 'gradient',
    css: 'linear-gradient(135deg, #DFE5EA 0%, #C9D3DC 100%)',
  },
  {
    id: 'ochre-paper',
    name: 'Ochre Paper',
    kind: 'gradient',
    css: 'linear-gradient(135deg, #EFE5D0 0%, #DFCFAF 100%)',
  },
  {
    id: 'solid-charcoal',
    name: 'Charcoal',
    kind: 'solid',
    css: '#2B2B2B',
  },
  {
    id: 'solid-navy',
    name: 'Deep Ink',
    kind: 'solid',
    css: '#1F2D3D',
  },
  {
    id: 'solid-forest',
    name: 'Pine',
    kind: 'solid',
    css: '#233329',
  },
  {
    id: 'solid-ivory',
    name: 'Warm Ivory',
    kind: 'solid',
    css: '#F1EFEA',
  },
];

// Keep backwards compatibility export alias
export const COVER_GRADIENTS = COVER_PRESETS;

export function resolveCoverGradientCss(idOrCss: string): string {
  const preset = COVER_PRESETS.find((g) => g.id === idOrCss);
  return preset ? preset.css : idOrCss;
}
