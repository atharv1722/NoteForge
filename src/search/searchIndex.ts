import type {
  PageDocument,
  PlainTextIndex,
  SearchMatchCategory,
  TreeNodeMeta,
} from '../../shared/types';
import { extractPlainTextIndex } from '../../shared/textExtractor';
import { storage } from '../storage';

export type SearchSortMode = 'relevance' | 'edited' | 'created';

export interface SearchFilterOptions {
  titleOnly?: boolean;
  inCurrentPage?: boolean;
  activePageId?: string | null;
  sortBy?: SearchSortMode;
}

export interface EnhancedSearchResult {
  key: string;
  pageId: string;
  title: string;
  icon: string;
  breadcrumb: string[];
  matchType: SearchMatchCategory;
  snippet: string;
  createdAt: string;
  updatedAt: string;
  score: number;
}

interface IndexedPageEntry {
  pageId: string;
  title: string;
  icon: string;
  breadcrumb: string[];
  createdAt: string;
  updatedAt: string;
  lastOpenedAt: string;
  plainTextIndex: PlainTextIndex;
  databaseText: string[];
}

function buildBreadcrumb(
  nodeId: string,
  nodeMap: Map<string, TreeNodeMeta>
): string[] {
  const crumbs: string[] = [];
  let cursor = nodeMap.get(nodeId) ?? null;
  let guard = 0;
  while (cursor?.parentId && guard < 20) {
    const parent = nodeMap.get(cursor.parentId);
    if (!parent) break;
    crumbs.unshift(parent.title?.trim() || 'Untitled');
    cursor = parent;
    guard++;
  }
  return crumbs;
}

export function extractSnippet(
  text: string,
  queryLower: string,
  radius = 65
): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (!queryLower) return clean.slice(0, radius * 2);

  const lower = clean.toLowerCase();
  const idx = lower.indexOf(queryLower);
  if (idx === -1) return clean.slice(0, radius * 2);

  const start = Math.max(0, idx - radius);
  const end = Math.min(clean.length, idx + queryLower.length + radius);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < clean.length ? '…' : '';
  return `${prefix}${clean.slice(start, end)}${suffix}`;
}

function extractDatabaseSearchChunks(doc: PageDocument): string[] {
  if (!doc.database) return [];
  const chunks: string[] = [];
  for (const row of doc.database.rows) {
    const vals: string[] = [];
    for (const v of Object.values(row.values)) {
      if (v === null || v === undefined || typeof v === 'boolean') continue;
      if (Array.isArray(v)) {
        const joined = v.filter(Boolean).join(', ');
        if (joined) vals.push(joined);
      } else {
        const s = String(v).trim();
        if (s) vals.push(s);
      }
    }
    if (vals.length > 0) chunks.push(vals.join(' • '));
  }
  return chunks;
}

class LocalSearchIndex {
  private entries = new Map<string, IndexedPageEntry>();
  private syncedTimestamps = new Map<string, string>();
  private syncingPromise: Promise<void> | null = null;

  upsertPageDocument(doc: PageDocument, treeNodes: TreeNodeMeta[]): void {
    const activeNodes = treeNodes.filter((n) => !n.isTrashed);
    const nodeMap = new Map(activeNodes.map((n) => [n.id, n]));
    const meta = nodeMap.get(doc.id);
    const index =
      doc.plainTextIndex && doc.plainTextIndex.fullText !== undefined
        ? doc.plainTextIndex
        : extractPlainTextIndex(doc.title, doc.content, treeNodes);

    this.entries.set(doc.id, {
      pageId: doc.id,
      title: doc.title || 'Untitled',
      icon: doc.icon || meta?.icon || '',
      breadcrumb: buildBreadcrumb(doc.id, nodeMap),
      createdAt: doc.createdAt || meta?.createdAt || '',
      updatedAt: doc.updatedAt || meta?.updatedAt || '',
      lastOpenedAt: meta?.lastOpenedAt || doc.updatedAt || '',
      plainTextIndex: index,
      databaseText: extractDatabaseSearchChunks(doc),
    });
    this.syncedTimestamps.set(doc.id, doc.updatedAt || meta?.updatedAt || '');
  }

  async syncWithStorage(
    treeNodes: TreeNodeMeta[],
    activePage?: PageDocument | null
  ): Promise<void> {
    if (this.syncingPromise) {
      await this.syncingPromise;
    }

    const doSync = async () => {
      const activeNodes = treeNodes.filter((n) => !n.isTrashed);
      const validIds = new Set(activeNodes.map((n) => n.id));
      const nodeMap = new Map(activeNodes.map((n) => [n.id, n]));

      // Remove trashed/deleted entries
      for (const id of Array.from(this.entries.keys())) {
        if (!validIds.has(id)) {
          this.entries.delete(id);
          this.syncedTimestamps.delete(id);
        }
      }

      // Immediately refresh active page from live React state so unsaved edits match
      if (activePage && validIds.has(activePage.id)) {
        const freshIndex = extractPlainTextIndex(
          activePage.title,
          activePage.content,
          treeNodes
        );
        this.upsertPageDocument(
          { ...activePage, plainTextIndex: freshIndex },
          treeNodes
        );
      }

      // Fetch only missing or modified pages from StorageAdapter
      const toFetch = activeNodes.filter((meta) => {
        if (activePage && meta.id === activePage.id) return false;
        const existing = this.entries.get(meta.id);
        if (!existing) return true;
        // Always refresh breadcrumb/title/lastOpenedAt even if body is cached
        existing.breadcrumb = buildBreadcrumb(meta.id, nodeMap);
        existing.icon = meta.icon;
        existing.lastOpenedAt = meta.lastOpenedAt || meta.updatedAt;
        return this.syncedTimestamps.get(meta.id) !== meta.updatedAt;
      });

      const batchSize = 8;
      for (let i = 0; i < toFetch.length; i += batchSize) {
        const batch = toFetch.slice(i, i + batchSize);
        await Promise.all(
          batch.map(async (meta) => {
            try {
              const doc = await storage.getPage(meta.id);
              const computedIdx =
                doc.plainTextIndex && doc.plainTextIndex.bodyText !== undefined
                  ? doc.plainTextIndex
                  : extractPlainTextIndex(doc.title, doc.content, treeNodes);
              this.upsertPageDocument(
                { ...doc, plainTextIndex: computedIdx },
                treeNodes
              );
              this.syncedTimestamps.set(meta.id, meta.updatedAt);
            } catch {
              // Ignore transient missing page
            }
          })
        );
      }
    };

    this.syncingPromise = doSync().finally(() => {
      this.syncingPromise = null;
    });
    await this.syncingPromise;
  }

  query(
    rawQuery: string,
    options: SearchFilterOptions = {}
  ): EnhancedSearchResult[] {
    const q = rawQuery.trim().toLowerCase();
    const titleOnly = Boolean(options.titleOnly);
    const inCurrentPage =
      Boolean(options.inCurrentPage) && Boolean(options.activePageId);
    const sortBy: SearchSortMode = options.sortBy ?? 'relevance';

    const pool = inCurrentPage
      ? Array.from(this.entries.values()).filter(
          (e) => e.pageId === options.activePageId
        )
      : Array.from(this.entries.values());

    // Special mode: searching inside the active page returns individual block matches
    if (inCurrentPage && pool.length === 1 && q) {
      const entry = pool[0];
      const hits: EnhancedSearchResult[] = [];

      if (entry.title.toLowerCase().includes(q)) {
        hits.push({
          key: `${entry.pageId}:title`,
          pageId: entry.pageId,
          title: entry.title,
          icon: entry.icon,
          breadcrumb: entry.breadcrumb,
          matchType: 'title',
          snippet: entry.title,
          createdAt: entry.createdAt,
          updatedAt: entry.updatedAt,
          score: 120,
        });
      }

      if (!titleOnly) {
        entry.plainTextIndex.headings.forEach((h, i) => {
          if (h.toLowerCase().includes(q)) {
            hits.push({
              key: `${entry.pageId}:h:${i}`,
              pageId: entry.pageId,
              title: entry.title,
              icon: entry.icon,
              breadcrumb: entry.breadcrumb,
              matchType: 'heading',
              snippet: extractSnippet(h, q),
              createdAt: entry.createdAt,
              updatedAt: entry.updatedAt,
              score: 95,
            });
          }
        });

        const bodyLines = entry.plainTextIndex.bodyText
          .split(/\n+/)
          .map((l) => l.trim())
          .filter(Boolean);
        bodyLines.forEach((line, i) => {
          if (line.toLowerCase().includes(q)) {
            hits.push({
              key: `${entry.pageId}:b:${i}`,
              pageId: entry.pageId,
              title: entry.title,
              icon: entry.icon,
              breadcrumb: entry.breadcrumb,
              matchType: 'body',
              snippet: extractSnippet(line, q),
              createdAt: entry.createdAt,
              updatedAt: entry.updatedAt,
              score: 65,
            });
          }
        });

        entry.plainTextIndex.codeBlocks.forEach((code, i) => {
          if (code.toLowerCase().includes(q)) {
            hits.push({
              key: `${entry.pageId}:c:${i}`,
              pageId: entry.pageId,
              title: entry.title,
              icon: entry.icon,
              breadcrumb: entry.breadcrumb,
              matchType: 'code',
              snippet: extractSnippet(code, q),
              createdAt: entry.createdAt,
              updatedAt: entry.updatedAt,
              score: 75,
            });
          }
        });

        entry.plainTextIndex.mathFormulas.forEach((m, i) => {
          if (m.toLowerCase().includes(q)) {
            hits.push({
              key: `${entry.pageId}:m:${i}`,
              pageId: entry.pageId,
              title: entry.title,
              icon: entry.icon,
              breadcrumb: entry.breadcrumb,
              matchType: 'math',
              snippet: extractSnippet(m, q, 55),
              createdAt: entry.createdAt,
              updatedAt: entry.updatedAt,
              score: 70,
            });
          }
        });

        entry.databaseText.forEach((rowStr, i) => {
          if (rowStr.toLowerCase().includes(q)) {
            hits.push({
              key: `${entry.pageId}:db:${i}`,
              pageId: entry.pageId,
              title: entry.title,
              icon: entry.icon,
              breadcrumb: entry.breadcrumb,
              matchType: 'body',
              snippet: extractSnippet(rowStr, q),
              createdAt: entry.createdAt,
              updatedAt: entry.updatedAt,
              score: 72,
            });
          }
        });
      }

      return hits.slice(0, 30);
    }

    // Empty query: return recent / sorted pages
    if (!q) {
      const sorted = pool.slice().sort((a, b) => {
        if (sortBy === 'created') {
          return (b.createdAt || b.updatedAt).localeCompare(
            a.createdAt || a.updatedAt
          );
        }
        if (sortBy === 'edited') {
          return b.updatedAt.localeCompare(a.updatedAt);
        }
        return (b.lastOpenedAt || b.updatedAt).localeCompare(
          a.lastOpenedAt || a.updatedAt
        );
      });

      return sorted.slice(0, 24).map((e) => ({
        key: e.pageId,
        pageId: e.pageId,
        title: e.title,
        icon: e.icon,
        breadcrumb: e.breadcrumb,
        matchType: 'title' as SearchMatchCategory,
        snippet:
          e.plainTextIndex.headings[0] ||
          e.plainTextIndex.bodyText.slice(0, 110).replace(/\s+/g, ' ').trim() ||
          '',
        createdAt: e.createdAt,
        updatedAt: e.updatedAt,
        score: 0,
      }));
    }

    const hits: EnhancedSearchResult[] = [];
    for (const entry of pool) {
      const titleLower = entry.title.toLowerCase();
      let matchType: SearchMatchCategory | null = null;
      let snippet = '';
      let score = 0;

      if (titleLower.includes(q)) {
        matchType = 'title';
        score = titleLower.startsWith(q) ? 130 : 110;
        snippet =
          entry.plainTextIndex.headings[0] ||
          extractSnippet(entry.plainTextIndex.bodyText, q) ||
          '';
      } else if (!titleOnly) {
        const matchedHeading = entry.plainTextIndex.headings.find((h) =>
          h.toLowerCase().includes(q)
        );
        if (matchedHeading) {
          matchType = 'heading';
          score = 90;
          snippet = extractSnippet(matchedHeading, q);
        } else {
          const matchedCode = entry.plainTextIndex.codeBlocks.find((c) =>
            c.toLowerCase().includes(q)
          );
          if (matchedCode) {
            matchType = 'code';
            score = 75;
            snippet = extractSnippet(matchedCode, q);
          } else {
            const matchedMath = entry.plainTextIndex.mathFormulas.find((m) =>
              m.toLowerCase().includes(q)
            );
            if (matchedMath) {
              matchType = 'math';
              score = 70;
              snippet = extractSnippet(matchedMath, q, 60);
            } else if (entry.plainTextIndex.bodyText.toLowerCase().includes(q)) {
              matchType = 'body';
              score = 55;
              snippet = extractSnippet(entry.plainTextIndex.bodyText, q);
            } else {
              const matchedDb = entry.databaseText.find((d) =>
                d.toLowerCase().includes(q)
              );
              if (matchedDb) {
                matchType = 'body';
                score = 60;
                snippet = extractSnippet(matchedDb, q);
              }
            }
          }
        }
      }

      if (matchType) {
        hits.push({
          key: entry.pageId,
          pageId: entry.pageId,
          title: entry.title,
          icon: entry.icon,
          breadcrumb: entry.breadcrumb,
          matchType,
          snippet,
          createdAt: entry.createdAt,
          updatedAt: entry.updatedAt,
          score,
        });
      }
    }

    hits.sort((a, b) => {
      if (sortBy === 'edited') {
        return b.updatedAt.localeCompare(a.updatedAt);
      }
      if (sortBy === 'created') {
        return b.createdAt.localeCompare(a.createdAt);
      }
      if (b.score !== a.score) return b.score - a.score;
      return b.updatedAt.localeCompare(a.updatedAt);
    });

    return hits.slice(0, 30);
  }
}

export const localSearchIndex = new LocalSearchIndex();
