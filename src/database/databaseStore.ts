import { useEffect, useState } from 'react';
import type { DatabaseData, TreeNodeMeta } from '../../shared/types';
import { storage } from '../storage';

export interface DatabaseRegistryEntry {
  pageId: string;
  title: string;
  icon: string;
  database: DatabaseData;
}

type Listener = () => void;

class DatabaseRegistryStore {
  private entries = new Map<string, DatabaseRegistryEntry>();
  private loadingIds = new Set<string>();
  private listeners = new Set<Listener>();

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  getSnapshot(): Map<string, DatabaseRegistryEntry> {
    return new Map(this.entries);
  }

  getEntry(pageId: string): DatabaseRegistryEntry | undefined {
    return this.entries.get(pageId);
  }

  setLocalEntry(
    pageId: string,
    title: string,
    icon: string,
    database: DatabaseData
  ): void {
    this.entries.set(pageId, { pageId, title, icon, database });
    this.emit();
  }

  async syncFromTree(treeNodes: TreeNodeMeta[]): Promise<void> {
    const dbNodes = treeNodes.filter(
      (n) => !n.isTrashed && n.pageType === 'database'
    );
    const activeIds = new Set(dbNodes.map((n) => n.id));

    let changed = false;
    for (const existingId of Array.from(this.entries.keys())) {
      if (!activeIds.has(existingId)) {
        this.entries.delete(existingId);
        changed = true;
      }
    }

    for (const node of dbNodes) {
      const existing = this.entries.get(node.id);
      if (existing) {
        if (existing.title !== node.title || existing.icon !== node.icon) {
          this.entries.set(node.id, {
            ...existing,
            title: node.title,
            icon: node.icon,
          });
          changed = true;
        }
        continue;
      }

      if (this.loadingIds.has(node.id)) continue;
      this.loadingIds.add(node.id);
      try {
        const doc = await storage.getPage(node.id);
        if (doc.database) {
          this.entries.set(node.id, {
            pageId: doc.id,
            title: doc.title,
            icon: doc.icon,
            database: doc.database,
          });
          changed = true;
        }
      } catch {
        // Ignore transient missing page during initialization
      } finally {
        this.loadingIds.delete(node.id);
      }
    }

    if (changed) {
      this.emit();
    }
  }

  async persistDatabase(
    pageId: string,
    database: DatabaseData,
    fallbackMeta?: { title?: string; icon?: string }
  ): Promise<void> {
    const existing = this.entries.get(pageId);
    this.entries.set(pageId, {
      pageId,
      title: fallbackMeta?.title ?? existing?.title ?? 'Untitled Database',
      icon: fallbackMeta?.icon ?? existing?.icon ?? 'eng:database:blue',
      database,
    });
    this.emit();
    try {
      await storage.updatePage(pageId, { database });
    } catch (err) {
      console.error('Failed to persist database update:', err);
    }
  }
}

export const databaseStore = new DatabaseRegistryStore();

export function useDatabaseRegistry(
  treeNodes: TreeNodeMeta[],
  currentPageId?: string,
  currentTitle?: string,
  currentIcon?: string,
  currentDatabase?: DatabaseData
): Map<string, DatabaseRegistryEntry> {
  const [snapshot, setSnapshot] = useState<Map<string, DatabaseRegistryEntry>>(
    () => databaseStore.getSnapshot()
  );

  useEffect(() => {
    const unsub = databaseStore.subscribe(() => {
      setSnapshot(databaseStore.getSnapshot());
    });
    void databaseStore.syncFromTree(treeNodes);
    return unsub;
  }, [treeNodes]);

  useEffect(() => {
    if (currentPageId && currentDatabase) {
      const existing = databaseStore.getEntry(currentPageId);
      if (
        !existing ||
        existing.database !== currentDatabase ||
        existing.title !== (currentTitle ?? existing.title)
      ) {
        databaseStore.setLocalEntry(
          currentPageId,
          currentTitle ?? existing?.title ?? 'Untitled Database',
          currentIcon ?? existing?.icon ?? 'eng:database:blue',
          currentDatabase
        );
      }
    }
  }, [currentPageId, currentTitle, currentIcon, currentDatabase]);

  if (currentPageId && currentDatabase && !snapshot.has(currentPageId)) {
    const merged = new Map(snapshot);
    merged.set(currentPageId, {
      pageId: currentPageId,
      title: currentTitle ?? 'Untitled Database',
      icon: currentIcon ?? 'eng:database:blue',
      database: currentDatabase,
    });
    return merged;
  }

  return snapshot;
}
