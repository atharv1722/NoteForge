import type {
  AssetUploadResponse,
  DatabaseData,
  PageComment,
  PageCover,
  PageDocument,
  PageHistorySnapshot,
  PagePreferences,
  ProseMirrorNode,
  SearchResultItem,
  StorageBackendMode,
  StorageStatus,
  WorkspaceExportBundle,
  WorkspaceMeta,
  WorkspaceTree,
} from '../../shared/types';

export interface CreatePageInput {
  parentId?: string | null;
  pageType?: 'page' | 'database';
  title?: string;
  icon?: string;
  cover?: PageCover;
  prefs?: Partial<PagePreferences>;
  isFavorite?: boolean;
  content?: ProseMirrorNode;
  database?: DatabaseData;
}

export interface UpdatePagePatch {
  title?: string;
  icon?: string;
  cover?: PageCover;
  content?: ProseMirrorNode;
  database?: DatabaseData;
  isFavorite?: boolean;
  lastOpenedAt?: string;
  prefs?: Partial<PagePreferences>;
  comments?: PageComment[];
  history?: PageHistorySnapshot[];
}

export interface StorageAdapter {
  readonly mode: StorageBackendMode;

  init(): Promise<void>;
  getStatus(): Promise<StorageStatus>;

  getMeta(): Promise<WorkspaceMeta>;
  updateMeta(patch: Partial<WorkspaceMeta>): Promise<WorkspaceMeta>;

  getTree(): Promise<WorkspaceTree>;
  getPage(pageId: string): Promise<PageDocument>;
  createPage(
    input: CreatePageInput
  ): Promise<{ page: PageDocument; tree: WorkspaceTree }>;
  updatePage(
    pageId: string,
    patch: UpdatePagePatch
  ): Promise<{ page: PageDocument; tree: WorkspaceTree }>;
  duplicatePage(
    pageId: string
  ): Promise<{ page: PageDocument; tree: WorkspaceTree }>;
  movePage(
    pageId: string,
    parentId: string | null,
    index: number
  ): Promise<{ tree: WorkspaceTree }>;
  trashPage(pageId: string): Promise<{ tree: WorkspaceTree }>;
  restorePage(pageId: string): Promise<{ tree: WorkspaceTree }>;
  permanentlyDeletePage(pageId: string): Promise<{ tree: WorkspaceTree }>;
  emptyTrash(): Promise<{ tree: WorkspaceTree }>;

  search(query: string): Promise<SearchResultItem[]>;

  uploadAsset(file: File): Promise<AssetUploadResponse>;
  readAsset(urlOrFilename: string): Promise<Blob | null>;
  resolveAssetUrl(url: string): Promise<string>;
  deleteAsset(urlOrFilename: string): Promise<void>;

  exportWorkspaceJson(): Promise<WorkspaceExportBundle>;
  downloadWorkspaceJson(): Promise<void>;
  importWorkspaceJson(
    bundle: WorkspaceExportBundle
  ): Promise<{ meta: WorkspaceMeta; tree: WorkspaceTree }>;
  resetWorkspace(): Promise<{
    meta: WorkspaceMeta;
    tree: WorkspaceTree;
    firstPage: PageDocument;
  }>;

  exportPagePdf(
    pageId: string,
    fallbackTitle: string
  ): Promise<{ mode: 'downloaded' | 'fallback-print' }>;
  exportPageMarkdown(pageId: string): Promise<void>;
  getPrintPageUrl(pageId: string, autoPrint?: boolean): string;
}
