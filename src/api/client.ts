import type {
  AssetUploadResponse,
  PageCover,
  PageDocument,
  ProseMirrorNode,
  SearchResultItem,
  WorkspaceSettings,
  WorkspaceTree,
} from '../../shared/types';
import { getStaticPrintUrl, staticApiClient } from './staticClient';

export const IS_STATIC_DEMO = import.meta.env.VITE_STATIC_DEMO === 'true';

export function getPrintPageUrl(pageId: string): string {
  if (IS_STATIC_DEMO) {
    return getStaticPrintUrl(pageId, false);
  }
  return `/print/${encodeURIComponent(pageId)}`;
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(errBody.error || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

const localServerApiClient = {
  async getSettings(): Promise<WorkspaceSettings> {
    const res = await fetch('/api/settings');
    return parseJsonOrThrow<WorkspaceSettings>(res);
  },

  async updateSettings(patch: Partial<WorkspaceSettings>): Promise<WorkspaceSettings> {
    const res = await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    return parseJsonOrThrow<WorkspaceSettings>(res);
  },

  async getTree(): Promise<WorkspaceTree> {
    const res = await fetch('/api/tree');
    return parseJsonOrThrow<WorkspaceTree>(res);
  },

  async getPage(pageId: string): Promise<PageDocument> {
    const res = await fetch(`/api/pages/${encodeURIComponent(pageId)}`);
    return parseJsonOrThrow<PageDocument>(res);
  },

  async createPage(input: {
    parentId?: string | null;
    title?: string;
    icon?: string;
    cover?: PageCover;
    content?: ProseMirrorNode;
  }): Promise<{ page: PageDocument; tree: WorkspaceTree }> {
    const res = await fetch('/api/pages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    return parseJsonOrThrow<{ page: PageDocument; tree: WorkspaceTree }>(res);
  },

  async updatePage(
    pageId: string,
    patch: {
      title?: string;
      icon?: string;
      cover?: PageCover;
      content?: ProseMirrorNode;
    }
  ): Promise<{ page: PageDocument; tree: WorkspaceTree }> {
    const res = await fetch(`/api/pages/${encodeURIComponent(pageId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    return parseJsonOrThrow<{ page: PageDocument; tree: WorkspaceTree }>(res);
  },

  async duplicatePage(
    pageId: string
  ): Promise<{ page: PageDocument; tree: WorkspaceTree }> {
    const res = await fetch(`/api/pages/${encodeURIComponent(pageId)}/duplicate`, {
      method: 'POST',
    });
    return parseJsonOrThrow<{ page: PageDocument; tree: WorkspaceTree }>(res);
  },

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
  },

  async trashPage(pageId: string): Promise<{ tree: WorkspaceTree }> {
    const res = await fetch(`/api/pages/${encodeURIComponent(pageId)}/trash`, {
      method: 'POST',
    });
    return parseJsonOrThrow<{ tree: WorkspaceTree }>(res);
  },

  async restorePage(pageId: string): Promise<{ tree: WorkspaceTree }> {
    const res = await fetch(`/api/pages/${encodeURIComponent(pageId)}/restore`, {
      method: 'POST',
    });
    return parseJsonOrThrow<{ tree: WorkspaceTree }>(res);
  },

  async permanentlyDeletePage(pageId: string): Promise<{ tree: WorkspaceTree }> {
    const res = await fetch(`/api/pages/${encodeURIComponent(pageId)}`, {
      method: 'DELETE',
    });
    return parseJsonOrThrow<{ tree: WorkspaceTree }>(res);
  },

  async emptyTrash(): Promise<{ tree: WorkspaceTree }> {
    const res = await fetch('/api/trash', {
      method: 'DELETE',
    });
    return parseJsonOrThrow<{ tree: WorkspaceTree }>(res);
  },

  async search(query: string): Promise<SearchResultItem[]> {
    const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
    const data = await parseJsonOrThrow<{ results: SearchResultItem[] }>(res);
    return data.results;
  },

  async uploadAsset(file: File): Promise<AssetUploadResponse> {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch('/api/assets', {
      method: 'POST',
      body: form,
    });
    return parseJsonOrThrow<AssetUploadResponse>(res);
  },

  async exportPdf(
    pageId: string,
    fallbackTitle: string
  ): Promise<{ mode: 'downloaded' | 'fallback-print' }> {
    const res = await fetch(`/api/export/pdf/${encodeURIComponent(pageId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientOrigin: window.location.origin }),
    });

    if (res.status === 503) {
      window.open(`/print/${encodeURIComponent(pageId)}?autoprint=1`, '_blank');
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
        .replace(/\s+/g, '_') || 'Notes';
    const filename = filenameMatch?.[1] || `${sanitized}.pdf`;

    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    return { mode: 'downloaded' };
  },

  downloadMarkdown(pageId: string): void {
    const link = document.createElement('a');
    link.href = `/api/export/markdown/${encodeURIComponent(pageId)}`;
    link.download = '';
    document.body.appendChild(link);
    link.click();
    link.remove();
  },

  downloadBackupZip(): void {
    const link = document.createElement('a');
    link.href = '/api/backup';
    link.download = '';
    document.body.appendChild(link);
    link.click();
    link.remove();
  },
};

export const apiClient = IS_STATIC_DEMO ? staticApiClient : localServerApiClient;
