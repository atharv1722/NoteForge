import type {
  AssetUploadResponse,
  PageDocument,
  SearchResultItem,
  StorageStatus,
  WorkspaceExportBundle,
  WorkspaceMeta,
  WorkspaceTree,
} from '../../shared/types';
import type {
  CreatePageInput,
  StorageAdapter,
  UpdatePagePatch,
} from './types';

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(errBody.error || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
}

export class LocalDiskAdapter implements StorageAdapter {
  readonly mode = 'local-disk' as const;

  async init(): Promise<void> {
    // Backend initializes ./workspace_data/ automatically on startup
  }

  async getStatus(): Promise<StorageStatus> {
    const res = await fetch('/api/storage/status');
    return parseJsonOrThrow<StorageStatus>(res);
  }

  async getMeta(): Promise<WorkspaceMeta> {
    const res = await fetch('/api/meta');
    return parseJsonOrThrow<WorkspaceMeta>(res);
  }

  async updateMeta(patch: Partial<WorkspaceMeta>): Promise<WorkspaceMeta> {
    const res = await fetch('/api/meta', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    return parseJsonOrThrow<WorkspaceMeta>(res);
  }

  async getTree(): Promise<WorkspaceTree> {
    const res = await fetch('/api/tree');
    return parseJsonOrThrow<WorkspaceTree>(res);
  }

  async getPage(pageId: string): Promise<PageDocument> {
    const res = await fetch(`/api/pages/${encodeURIComponent(pageId)}`);
    return parseJsonOrThrow<PageDocument>(res);
  }

  async createPage(
    input: CreatePageInput
  ): Promise<{ page: PageDocument; tree: WorkspaceTree }> {
    const res = await fetch('/api/pages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    return parseJsonOrThrow<{ page: PageDocument; tree: WorkspaceTree }>(res);
  }

  async updatePage(
    pageId: string,
    patch: UpdatePagePatch
  ): Promise<{ page: PageDocument; tree: WorkspaceTree }> {
    const res = await fetch(`/api/pages/${encodeURIComponent(pageId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    return parseJsonOrThrow<{ page: PageDocument; tree: WorkspaceTree }>(res);
  }

  async duplicatePage(
    pageId: string
  ): Promise<{ page: PageDocument; tree: WorkspaceTree }> {
    const res = await fetch(
      `/api/pages/${encodeURIComponent(pageId)}/duplicate`,
      { method: 'POST' }
    );
    return parseJsonOrThrow<{ page: PageDocument; tree: WorkspaceTree }>(res);
  }

  async movePage(
    pageId: string,
    parentId: string | null,
    index: number
  ): Promise<{ tree: WorkspaceTree }> {
    const res = await fetch(`/api/pages/${encodeURIComponent(pageId)}/move`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ parentId, index }),
    });
    return parseJsonOrThrow<{ tree: WorkspaceTree }>(res);
  }

  async trashPage(pageId: string): Promise<{ tree: WorkspaceTree }> {
    const res = await fetch(`/api/pages/${encodeURIComponent(pageId)}/trash`, {
      method: 'POST',
    });
    return parseJsonOrThrow<{ tree: WorkspaceTree }>(res);
  }

  async restorePage(pageId: string): Promise<{ tree: WorkspaceTree }> {
    const res = await fetch(
      `/api/pages/${encodeURIComponent(pageId)}/restore`,
      { method: 'POST' }
    );
    return parseJsonOrThrow<{ tree: WorkspaceTree }>(res);
  }

  async permanentlyDeletePage(
    pageId: string
  ): Promise<{ tree: WorkspaceTree }> {
    const res = await fetch(`/api/pages/${encodeURIComponent(pageId)}`, {
      method: 'DELETE',
    });
    return parseJsonOrThrow<{ tree: WorkspaceTree }>(res);
  }

  async emptyTrash(): Promise<{ tree: WorkspaceTree }> {
    const res = await fetch('/api/trash', { method: 'DELETE' });
    return parseJsonOrThrow<{ tree: WorkspaceTree }>(res);
  }

  async search(query: string): Promise<SearchResultItem[]> {
    const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
    const data = await parseJsonOrThrow<{ results: SearchResultItem[] }>(res);
    return data.results;
  }

  async uploadAsset(file: File): Promise<AssetUploadResponse> {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch('/api/assets', {
      method: 'POST',
      body: form,
    });
    return parseJsonOrThrow<AssetUploadResponse>(res);
  }

  async readAsset(urlOrFilename: string): Promise<Blob | null> {
    const url = urlOrFilename.startsWith('/')
      ? urlOrFilename
      : `/assets/${encodeURIComponent(urlOrFilename)}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    return res.blob();
  }

  async resolveAssetUrl(url: string): Promise<string> {
    if (url.startsWith('idb://asset/')) {
      return `/assets/${url.slice('idb://asset/'.length)}`;
    }
    return url;
  }

  async deleteAsset(urlOrFilename: string): Promise<void> {
    const filename = urlOrFilename.split('/').pop() || urlOrFilename;
    await fetch(`/api/assets/${encodeURIComponent(filename)}`, {
      method: 'DELETE',
    });
  }

  async exportWorkspaceJson(): Promise<WorkspaceExportBundle> {
    const res = await fetch('/api/workspace/export');
    return parseJsonOrThrow<WorkspaceExportBundle>(res);
  }

  async downloadWorkspaceJson(): Promise<void> {
    const bundle = await this.exportWorkspaceJson();
    const dateStamp = new Date().toISOString().slice(0, 10);
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    triggerBlobDownload(blob, `noteforge-workspace-${dateStamp}.json`);
  }

  async importWorkspaceJson(
    bundle: WorkspaceExportBundle
  ): Promise<{ meta: WorkspaceMeta; tree: WorkspaceTree }> {
    const res = await fetch('/api/workspace/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bundle),
    });
    return parseJsonOrThrow<{ meta: WorkspaceMeta; tree: WorkspaceTree }>(res);
  }

  async resetWorkspace(): Promise<{
    meta: WorkspaceMeta;
    tree: WorkspaceTree;
    firstPage: PageDocument;
  }> {
    const res = await fetch('/api/workspace/reset', { method: 'POST' });
    return parseJsonOrThrow<{
      meta: WorkspaceMeta;
      tree: WorkspaceTree;
      firstPage: PageDocument;
    }>(res);
  }

  getPrintPageUrl(pageId: string, autoPrint = false): string {
    const suffix = autoPrint ? '?autoprint=1' : '';
    return `/print/${encodeURIComponent(pageId)}${suffix}`;
  }

  async exportPagePdf(
    pageId: string,
    fallbackTitle: string
  ): Promise<{ mode: 'downloaded' | 'fallback-print' }> {
    const res = await fetch(`/api/export/pdf/${encodeURIComponent(pageId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientOrigin: window.location.origin }),
    });

    if (res.status === 503) {
      window.open(this.getPrintPageUrl(pageId, true), '_blank');
      return { mode: 'fallback-print' };
    }

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(errBody.error || 'PDF generation failed');
    }

    const blob = await res.blob();
    const disposition = res.headers.get('Content-Disposition') || '';
    const filenameMatch = disposition.match(/filename="([^"]+)"/);
    const sanitized =
      fallbackTitle
        .trim()
        .replace(/[<>:"/\\|?*]/g, '')
        .replace(/\s+/g, '_') || 'Untitled';
    const filename = filenameMatch?.[1] || `${sanitized}.pdf`;
    triggerBlobDownload(blob, filename);
    return { mode: 'downloaded' };
  }

  async exportPageMarkdown(pageId: string): Promise<void> {
    const link = document.createElement('a');
    link.href = `/api/export/markdown/${encodeURIComponent(pageId)}`;
    link.download = '';
    document.body.appendChild(link);
    link.click();
    link.remove();
  }
}
