import React, { useEffect, useState } from 'react';
import type { PageDocument, TreeNodeMeta } from '../../../shared/types';
import { storage } from '../../storage';
import { WorkspaceProvider } from '../../context/WorkspaceContext';
import { PageHeader } from '../PageHeader/PageHeader';
import { NoteEditor } from '../Editor/NoteEditor';

export const PrintPageView: React.FC<{ pageId: string }> = ({ pageId }) => {
  const [page, setPage] = useState<PageDocument | null>(null);
  const [treeNodes, setTreeNodes] = useState<TreeNodeMeta[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Force light mode on <html> regardless of user's active Dark / OLED theme
  useEffect(() => {
    const htmlEl = document.documentElement;
    const wasDark = htmlEl.classList.contains('dark');
    const prevTheme = htmlEl.getAttribute('data-theme');
    htmlEl.classList.remove('dark');
    htmlEl.setAttribute('data-theme', 'light');
    document.body.style.backgroundColor = '#FFFFFF';
    document.body.style.color = '#111827';

    return () => {
      if (wasDark) htmlEl.classList.add('dark');
      if (prevTheme) htmlEl.setAttribute('data-theme', prevTheme);
      document.body.style.backgroundColor = '';
      document.body.style.color = '';
      document.body.removeAttribute('data-print-ready');
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    document.body.removeAttribute('data-print-ready');

    async function load() {
      try {
        const [loadedPage, loadedTree] = await Promise.all([
          storage.getPage(pageId),
          storage.getTree(),
        ]);
        if (cancelled) return;
        setPage(loadedPage);
        setTreeNodes(loadedTree.nodes);
        document.title = `${loadedPage.title || 'Untitled'} — NoteForge Print`;
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
          document.body.setAttribute('data-print-ready', 'true');
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [pageId]);

  // Signal data-print-ready="true" once fonts and all images finish loading
  useEffect(() => {
    if (!page) return;
    let cancelled = false;

    async function waitForAssets() {
      if ('fonts' in document) {
        await document.fonts.ready.catch(() => undefined);
      }

      // Allow TipTap NodeViews & KaTeX DOM to commit
      await new Promise((r) => setTimeout(r, 120));

      const images = Array.from(document.querySelectorAll('img'));
      await Promise.all(
        images.map(
          (img) =>
            new Promise<void>((resolve) => {
              if (img.complete) {
                resolve();
                return;
              }
              img.addEventListener('load', () => resolve(), { once: true });
              img.addEventListener('error', () => resolve(), { once: true });
              setTimeout(resolve, 4000);
            })
        )
      );

      if (cancelled) return;
      document.body.setAttribute('data-print-ready', 'true');

      const params = new URLSearchParams(window.location.search);
      if (params.get('autoprint') === '1') {
        setTimeout(() => {
          window.print();
        }, 250);
      }
    }

    void waitForAssets();
    return () => {
      cancelled = true;
    };
  }, [page]);

  if (error) {
    return (
      <div className="noteforge-print-root min-h-screen p-12 text-center">
        <h1 className="text-xl font-bold text-red-600 mb-2">
          Unable to load page for PDF export
        </h1>
        <p className="text-sm text-gray-600">{error}</p>
      </div>
    );
  }

  if (!page) {
    return (
      <div className="noteforge-print-root min-h-screen p-12 text-center text-sm text-gray-500">
        Preparing NotebookLM vector print layout...
      </div>
    );
  }

  return (
    <WorkspaceProvider
      value={{
        treeNodes,
        activePageId: page.id,
        isPrintMode: true,
        forceExpandAll: true,
        onNavigatePage: () => undefined,
        onOpenLightbox: () => undefined,
      }}
    >
      <main className="noteforge-print-root min-h-screen bg-white text-[#111827] pb-12">
        <div className="max-w-4xl mx-auto">
          <PageHeader
            title={page.title}
            icon={page.icon}
            cover={page.cover}
            isPrintMode={true}
            onChangeTitle={() => undefined}
            onChangeIcon={() => undefined}
            onChangeCover={() => undefined}
          />

          <div className="px-6 sm:px-14 pt-2">
            <NoteEditor
              pageId={page.id}
              initialContent={page.content}
              treeNodes={treeNodes}
              readOnly={true}
              isPrintMode={true}
            />
          </div>
        </div>
      </main>
    </WorkspaceProvider>
  );
};
