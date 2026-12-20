import React, { useMemo, useRef, useState } from 'react';
import { mergeAttributes, Node } from '@tiptap/core';
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import {
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  Trash2,
  Upload,
  Youtube,
} from 'lucide-react';
import { storage, useResolvedAssetUrl } from '../../../storage';
import { useWorkspaceContext } from '../../../context/WorkspaceContext';

type EmbedKind = 'youtube' | 'pdf' | 'iframe';

function parseYouTubeId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtube\.com\/watch\?.*&v=)([a-zA-Z0-9_-]{11})/,
    /youtu\.be\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
  ];
  for (const re of patterns) {
    const m = trimmed.match(re);
    if (m?.[1]) return m[1];
  }
  return null;
}

function detectEmbedKind(url: string): EmbedKind {
  if (parseYouTubeId(url)) return 'youtube';
  if (/\.pdf(?:[?#]|$)/i.test(url) || url.startsWith('idb-asset://')) {
    return 'pdf';
  }
  return 'iframe';
}

function normalizeUrl(raw: string): string {
  const t = raw.trim();
  if (!t) return '';
  if (
    t.startsWith('http://') ||
    t.startsWith('https://') ||
    t.startsWith('/') ||
    t.startsWith('idb-asset://')
  ) {
    return t;
  }
  return `https://${t}`;
}

const EmbedBlockView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  deleteNode,
  editor,
  selected,
}) => {
  const { isPrintMode } = useWorkspaceContext();
  const url = String(node.attrs.url || '');
  const resolvedUrl = useResolvedAssetUrl(url);
  const kind = (node.attrs.kind as EmbedKind) || (url ? detectEmbedKind(url) : 'iframe');
  const title = String(node.attrs.title || '');
  const height = Math.max(240, Math.min(900, Number(node.attrs.height || 460)));

  const [draftUrl, setDraftUrl] = useState(url);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const youtubeId = useMemo(
    () => (kind === 'youtube' || url ? parseYouTubeId(url) : null),
    [kind, url]
  );

  const handleSubmitUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeUrl(draftUrl);
    if (!clean) return;
    const detected = detectEmbedKind(clean);
    updateAttributes({
      url: clean,
      kind: detected,
      title: detected === 'youtube' ? 'YouTube Video' : clean,
    });
  };

  const handleUploadPdf = async (file: File) => {
    setUploadingPdf(true);
    try {
      const saved = await storage.uploadAsset(file);
      updateAttributes({
        url: saved.url,
        kind: 'pdf',
        title: file.name,
        height: 560,
      });
    } catch (err) {
      console.error('PDF embed upload failed:', err);
    } finally {
      setUploadingPdf(false);
    }
  };

  if (!url && !isPrintMode) {
    return (
      <NodeViewWrapper className="noteforge-embed-block my-3">
        <div
          contentEditable={false}
          className="rounded-xl border border-dashed border-borderStrong bg-elevated/60 p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-medium text-textPrimary">
              <Globe className="w-4 h-4 text-accent" />
              <span>Embed YouTube video, inline PDF, or web page</span>
            </div>
            <button
              type="button"
              onClick={() => deleteNode()}
              title="Remove embed"
              className="p-1 rounded-md text-textMuted hover:text-[var(--notion-text-red)] hover:bg-hover transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <form onSubmit={handleSubmitUrl} className="flex items-center gap-2">
            <input
              type="text"
              value={draftUrl}
              onChange={(e) => setDraftUrl(e.target.value)}
              placeholder="Paste YouTube link, PDF URL, or embed URL..."
              autoFocus
              className="flex-1 px-3 py-1.5 rounded-lg bg-canvas border border-borderSubtle text-xs text-textPrimary placeholder:text-textMuted focus:outline-none focus:border-accent"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-accent text-white text-xs font-medium hover:opacity-90 transition shrink-0"
            >
              Embed link
            </button>
          </form>

          <div className="flex items-center gap-2 text-xs text-textMuted">
            <span>or</span>
            <button
              type="button"
              disabled={uploadingPdf}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-borderSubtle bg-canvas hover:bg-hover text-textSecondary hover:text-textPrimary transition"
            >
              {uploadingPdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              <span>
                {uploadingPdf ? 'Uploading PDF...' : 'Upload local PDF for inline preview'}
              </span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUploadPdf(f);
              }}
            />
          </div>
        </div>
      </NodeViewWrapper>
    );
  }

  if (!url) return null;

  const effectiveSrc = resolvedUrl || url;

  return (
    <NodeViewWrapper className="noteforge-embed-block noteforge-avoid-break group/embed my-3">
      <div
        contentEditable={false}
        className={`rounded-xl border overflow-hidden bg-elevated/60 transition ${
          selected && !isPrintMode
            ? 'border-accent ring-1 ring-accent/30'
            : 'border-borderSubtle'
        }`}
      >
        {/* Subtle Header */}
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-borderSubtle text-xs select-none">
          <div className="flex items-center gap-2 min-w-0 text-textSecondary">
            {youtubeId ? (
              <Youtube className="w-3.5 h-3.5 text-[var(--notion-text-red)] shrink-0" />
            ) : kind === 'pdf' ? (
              <FileText className="w-3.5 h-3.5 text-accent shrink-0" />
            ) : (
              <Globe className="w-3.5 h-3.5 text-textMuted shrink-0" />
            )}
            <span className="truncate font-medium text-textPrimary">
              {title || url}
            </span>
          </div>

          {!isPrintMode && (
            <div className="no-print flex items-center gap-1 shrink-0">
              {kind === 'pdf' && editor.isEditable && (
                <select
                  aria-label="Preview height"
                  value={height}
                  onChange={(e) =>
                    updateAttributes({ height: Number(e.target.value) })
                  }
                  className="bg-canvas border border-borderSubtle rounded px-1.5 py-0.5 text-[11px] text-textSecondary focus:outline-none"
                >
                  <option value={360}>Compact</option>
                  <option value={560}>Medium</option>
                  <option value={760}>Tall</option>
                </select>
              )}
              <a
                href={effectiveSrc}
                target="_blank"
                rel="noopener noreferrer"
                title="Open original in new tab"
                className="p-1 rounded hover:bg-hover text-textMuted hover:text-textPrimary transition"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              {editor.isEditable && (
                <button
                  type="button"
                  onClick={() => deleteNode()}
                  title="Remove embed"
                  className="p-1 rounded text-textMuted hover:text-[var(--notion-text-red)] hover:bg-hover transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Embed Viewport */}
        {isPrintMode ? (
          <div className="px-4 py-3 text-xs text-textSecondary">
            Embedded {kind.toUpperCase()}: {url}
          </div>
        ) : youtubeId ? (
          <div className="relative w-full aspect-video bg-black">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${youtubeId}`}
              title={title || 'YouTube video'}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="absolute inset-0 w-full h-full border-0"
            />
          </div>
        ) : kind === 'pdf' ? (
          <iframe
            src={effectiveSrc}
            title={title || 'PDF Preview'}
            style={{ height: `${height}px` }}
            className="w-full border-0 bg-white"
          />
        ) : (
          <iframe
            src={effectiveSrc}
            title={title || 'Embedded content'}
            style={{ height: `${height}px` }}
            sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
            className="w-full border-0 bg-canvas"
          />
        )}
      </div>
    </NodeViewWrapper>
  );
};

export const EmbedBlock = Node.create({
  name: 'embedBlock',
  group: 'block',
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      url: { default: '' },
      kind: { default: 'iframe' },
      title: { default: '' },
      height: { default: 460 },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-embed-block]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-embed-block': 'true' }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(EmbedBlockView);
  },
});
