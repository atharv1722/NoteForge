import { useEffect, useState } from 'react';
import type { StorageBackendMode } from '../../shared/types';
import { IndexedDbAdapter } from './indexedDbAdapter';
import { LocalDiskAdapter } from './localDiskAdapter';
import type {
  CreatePageInput,
  StorageAdapter,
  UpdatePagePatch,
} from './types';

export type { StorageAdapter, CreatePageInput, UpdatePagePatch };

function isLocalhostHost(): boolean {
  if (typeof window === 'undefined') return false;
  const h = window.location.hostname;
  return h === '127.0.0.1' || h === 'localhost' || h === '[::1]';
}

async function detectActiveAdapter(): Promise<StorageAdapter> {
  if (isLocalhostHost()) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 700);
    try {
      const res = await fetch('/api/health', {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (res.ok) {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const data = (await res.json()) as { status?: string };
          if (data?.status === 'ok') {
            const disk = new LocalDiskAdapter();
            await disk.init();
            return disk;
          }
        }
      }
    } catch {
      // Backend unreachable -> seamlessly fall back to IndexedDB
    } finally {
      window.clearTimeout(timeout);
    }
  }

  const idb = new IndexedDbAdapter();
  await idb.init();
  return idb;
}

let resolvedAdapter: StorageAdapter | null = null;
let resolvingPromise: Promise<StorageAdapter> | null = null;

export async function getStorageAdapter(): Promise<StorageAdapter> {
  if (resolvedAdapter) return resolvedAdapter;
  if (!resolvingPromise) {
    resolvingPromise = detectActiveAdapter().then((adapter) => {
      resolvedAdapter = adapter;
      return adapter;
    });
  }
  return resolvingPromise;
}

export const storage = {
  get activeMode(): StorageBackendMode {
    return resolvedAdapter?.mode ?? 'indexeddb';
  },

  async init(): Promise<StorageAdapter> {
    return getStorageAdapter();
  },

  async getStatus() {
    return (await getStorageAdapter()).getStatus();
  },

  async getMeta() {
    return (await getStorageAdapter()).getMeta();
  },

  async updateMeta(patch: Parameters<StorageAdapter['updateMeta']>[0]) {
    return (await getStorageAdapter()).updateMeta(patch);
  },

  async getTree() {
    return (await getStorageAdapter()).getTree();
  },

  async getPage(pageId: string) {
    return (await getStorageAdapter()).getPage(pageId);
  },

  async createPage(input: CreatePageInput) {
    return (await getStorageAdapter()).createPage(input);
  },

  async updatePage(pageId: string, patch: UpdatePagePatch) {
    return (await getStorageAdapter()).updatePage(pageId, patch);
  },

  async duplicatePage(pageId: string) {
    return (await getStorageAdapter()).duplicatePage(pageId);
  },

  async movePage(pageId: string, parentId: string | null, index: number) {
    return (await getStorageAdapter()).movePage(pageId, parentId, index);
  },

  async trashPage(pageId: string) {
    return (await getStorageAdapter()).trashPage(pageId);
  },

  async restorePage(pageId: string) {
    return (await getStorageAdapter()).restorePage(pageId);
  },

  async permanentlyDeletePage(pageId: string) {
    return (await getStorageAdapter()).permanentlyDeletePage(pageId);
  },

  async emptyTrash() {
    return (await getStorageAdapter()).emptyTrash();
  },

  async search(query: string) {
    return (await getStorageAdapter()).search(query);
  },

  async uploadAsset(file: File) {
    return (await getStorageAdapter()).uploadAsset(file);
  },

  async readAsset(urlOrFilename: string) {
    return (await getStorageAdapter()).readAsset(urlOrFilename);
  },

  async resolveAssetUrl(url: string) {
    return (await getStorageAdapter()).resolveAssetUrl(url);
  },

  async deleteAsset(urlOrFilename: string) {
    return (await getStorageAdapter()).deleteAsset(urlOrFilename);
  },

  async exportWorkspaceJson() {
    return (await getStorageAdapter()).exportWorkspaceJson();
  },

  async downloadWorkspaceJson() {
    return (await getStorageAdapter()).downloadWorkspaceJson();
  },

  async importWorkspaceJson(
    bundle: Parameters<StorageAdapter['importWorkspaceJson']>[0]
  ) {
    return (await getStorageAdapter()).importWorkspaceJson(bundle);
  },

  async resetWorkspace() {
    return (await getStorageAdapter()).resetWorkspace();
  },

  async exportPagePdf(pageId: string, fallbackTitle: string) {
    return (await getStorageAdapter()).exportPagePdf(pageId, fallbackTitle);
  },

  async exportPageMarkdown(pageId: string) {
    return (await getStorageAdapter()).exportPageMarkdown(pageId);
  },

  getPrintPageUrl(pageId: string, autoPrint = false): string {
    if (resolvedAdapter) {
      return resolvedAdapter.getPrintPageUrl(pageId, autoPrint);
    }
    const baseUrl = import.meta.env.BASE_URL || '/';
    const suffix = autoPrint ? '&autoprint=1' : '';
    return `${baseUrl}?print=${encodeURIComponent(pageId)}${suffix}`;
  },
};

export function useResolvedAssetUrl(rawUrl: string): string {
  const [resolved, setResolved] = useState<string>(() =>
    rawUrl.startsWith('idb://') ? '' : rawUrl
  );

  useEffect(() => {
    if (!rawUrl) {
      setResolved('');
      return;
    }
    if (!rawUrl.startsWith('idb://')) {
      setResolved(rawUrl);
      return;
    }

    let cancelled = false;
    void storage.resolveAssetUrl(rawUrl).then((url) => {
      if (!cancelled) setResolved(url);
    });
    return () => {
      cancelled = true;
    };
  }, [rawUrl]);

  return resolved;
}
