import React, { useRef, useState } from 'react';
import { mergeAttributes, Node } from '@tiptap/core';
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ImagePlus,
  Loader2,
  Maximize2,
  StretchHorizontal,
  Trash2,
} from 'lucide-react';
import { storage, useResolvedAssetUrl } from '../../../storage';
import { useWorkspaceContext } from '../../../context/WorkspaceContext';

const ImageBlockView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  deleteNode,
  editor,
  selected,
}) => {
  const { isPrintMode, onOpenLightbox } = useWorkspaceContext();
  const src = String(node.attrs.src || '');
  const resolvedSrc = useResolvedAssetUrl(src);
  const alt = String(node.attrs.alt || '');
  const caption = String(node.attrs.caption || '');
  const width = Math.min(100, Math.max(25, Number(node.attrs.width || 85)));
  const align = (node.attrs.align as 'left' | 'center' | 'right' | 'full') || 'center';

  const [uploading, setUploading] = useState(false);
  const [resizingWidth, setResizingWidth] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const effectiveWidth = align === 'full' ? 100 : resizingWidth ?? width;

  const handleFileSelect = async (file: File) => {
    setUploading(true);
    try {
      const uploaded = await storage.uploadAsset(file);
      updateAttributes({
        src: uploaded.url,
        alt: file.name.replace(/\.[^.]+$/, ''),
      });
    } catch (err) {
      console.error('Image upload failed:', err);
    } finally {
      setUploading(false);
    }
  };

  const startResize = (
    e: React.MouseEvent,
    side: 'left' | 'right'
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const hostEl = containerRef.current?.parentElement;
    if (!hostEl) return;

    const hostWidth = hostEl.getBoundingClientRect().width || 720;
    const startX = e.clientX;
    const initialPct = effectiveWidth;

    const onMove = (moveEvent: MouseEvent) => {
      const deltaPx =
        side === 'right'
          ? moveEvent.clientX - startX
          : startX - moveEvent.clientX;
      const factor = align === 'center' ? 2 : 1;
      const deltaPct = ((deltaPx * factor) / hostWidth) * 100;
      const next = Math.round(Math.min(100, Math.max(25, initialPct + deltaPct)));
      setResizingWidth(next);
    };

    const onUp = (upEvent: MouseEvent) => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      const deltaPx =
        side === 'right' ? upEvent.clientX - startX : startX - upEvent.clientX;
      const factor = align === 'center' ? 2 : 1;
      const deltaPct = ((deltaPx * factor) / hostWidth) * 100;
      const finalPct = Math.round(
        Math.min(100, Math.max(25, initialPct + deltaPct))
      );
      setResizingWidth(null);
      updateAttributes({
        width: finalPct,
        align: align === 'full' ? 'center' : align,
      });
    };

    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  };

  if (!src && !isPrintMode) {
    return (
      <NodeViewWrapper className="my-3">
        <div
          contentEditable={false}
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) void handleFileSelect(f);
          }}
          className="flex items-center justify-between px-4 py-4 rounded-xl border border-dashed border-borderStrong bg-elevated/60 hover:bg-hover/70 cursor-pointer transition"
        >
          <div className="flex items-center gap-3">
            {uploading ? (
              <Loader2 className="w-5 h-5 text-accent animate-spin" />
            ) : (
              <ImagePlus className="w-5 h-5 text-accent" />
            )}
            <div>
              <div className="text-sm font-medium text-textPrimary">
                {uploading
                  ? 'Saving image to ./workspace_data/assets/...'
                  : 'Upload local image or hand-drawn diagram'}
              </div>
              <div className="text-xs text-textMuted">
                Click to choose PNG, JPG, WebP, or SVG — or paste directly anywhere with Ctrl+V
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              deleteNode();
            }}
            className="p-1.5 rounded-lg text-textMuted hover:text-rose-400 hover:bg-rose-500/10 transition"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,.svg"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFileSelect(f);
            }}
          />
        </div>
      </NodeViewWrapper>
    );
  }

  if (!src) return null;

  const justifyClass =
    align === 'left'
      ? 'justify-start'
      : align === 'right'
      ? 'justify-end'
      : 'justify-center';

  return (
    <NodeViewWrapper className="noteforge-image-figure noteforge-avoid-break my-4">
      <div className={`w-full flex ${justifyClass}`}>
        <figure
          ref={containerRef}
          style={{ width: `${effectiveWidth}%` }}
          className="group/img relative m-0 max-w-full"
        >
          <div
            className={`relative rounded-xl overflow-hidden border transition ${
              selected && !isPrintMode
                ? 'border-accent ring-2 ring-accent/30'
                : 'border-borderSubtle'
            }`}
          >
            {resolvedSrc ? (
              <img
                src={resolvedSrc}
                alt={alt || caption || 'Note diagram'}
                onClick={() => {
                  if (!isPrintMode) {
                    onOpenLightbox(resolvedSrc, caption || alt);
                  }
                }}
                className={`w-full h-auto block select-none ${
                  isPrintMode ? '' : 'cursor-zoom-in'
                }`}
              />
            ) : (
              <div className="w-full h-24 flex items-center justify-center bg-elevated text-xs text-textMuted gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading image...</span>
              </div>
            )}

            {/* Hover Controls Overlay */}
            {!isPrintMode && editor.isEditable && (
              <>
                <div
                  contentEditable={false}
                  className="no-print opacity-0 group-hover/img:opacity-100 transition-opacity absolute top-2.5 right-2.5 flex items-center gap-1 px-1.5 py-1 rounded-lg bg-[#0A0C10]/85 backdrop-blur border border-white/15 text-white shadow-lg"
                >
                  <button
                    type="button"
                    title="Align Left"
                    onClick={(e) => {
                      e.stopPropagation();
                      updateAttributes({
                        align: 'left',
                        width: align === 'full' ? 75 : width,
                      });
                    }}
                    className={`p-1 rounded ${
                      align === 'left' ? 'bg-accent text-white' : 'hover:bg-white/15'
                    }`}
                  >
                    <AlignLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Align Center"
                    onClick={(e) => {
                      e.stopPropagation();
                      updateAttributes({
                        align: 'center',
                        width: align === 'full' ? 80 : width,
                      });
                    }}
                    className={`p-1 rounded ${
                      align === 'center' ? 'bg-accent text-white' : 'hover:bg-white/15'
                    }`}
                  >
                    <AlignCenter className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Align Right"
                    onClick={(e) => {
                      e.stopPropagation();
                      updateAttributes({
                        align: 'right',
                        width: align === 'full' ? 75 : width,
                      });
                    }}
                    className={`p-1 rounded ${
                      align === 'right' ? 'bg-accent text-white' : 'hover:bg-white/15'
                    }`}
                  >
                    <AlignRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Full Width (100%)"
                    onClick={(e) => {
                      e.stopPropagation();
                      updateAttributes({ align: 'full', width: 100 });
                    }}
                    className={`p-1 rounded ${
                      align === 'full' ? 'bg-accent text-white' : 'hover:bg-white/15'
                    }`}
                  >
                    <StretchHorizontal className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-px h-3.5 bg-white/20 mx-0.5" />
                  <button
                    type="button"
                    title="Open Lightbox Zoom"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenLightbox(resolvedSrc || src, caption || alt);
                    }}
                    className="p-1 rounded hover:bg-white/15"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Remove Image"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteNode();
                    }}
                    className="p-1 rounded text-rose-400 hover:bg-rose-500/20"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Left & Right Resize Drag Handles */}
                <div
                  contentEditable={false}
                  onMouseDown={(e) => startResize(e, 'left')}
                  title="Drag to resize width (25%–100%)"
                  className="no-print opacity-0 group-hover/img:opacity-100 transition-opacity absolute left-1.5 top-1/2 -translate-y-1/2 w-2 h-12 rounded-full bg-white/85 border border-slate-900/50 shadow cursor-ew-resize hover:bg-accent"
                />
                <div
                  contentEditable={false}
                  onMouseDown={(e) => startResize(e, 'right')}
                  title="Drag to resize width (25%–100%)"
                  className="no-print opacity-0 group-hover/img:opacity-100 transition-opacity absolute right-1.5 top-1/2 -translate-y-1/2 w-2 h-12 rounded-full bg-white/85 border border-slate-900/50 shadow cursor-ew-resize hover:bg-accent"
                />

                {resizingWidth !== null && (
                  <div
                    contentEditable={false}
                    className="no-print absolute bottom-2.5 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-[#0A0C10]/90 text-white text-xs font-mono border border-white/15"
                  >
                    {resizingWidth}%
                  </div>
                )}
              </>
            )}
          </div>

          {/* Caption */}
          {isPrintMode ? (
            caption ? (
              <figcaption className="mt-2 text-center text-xs text-gray-600 italic">
                {caption}
              </figcaption>
            ) : null
          ) : (
            <input
              type="text"
              value={caption}
              readOnly={!editor.isEditable}
              onChange={(e) => updateAttributes({ caption: e.target.value })}
              placeholder="Write a figure caption..."
              className={`mt-1.5 w-full bg-transparent text-xs text-textSecondary placeholder:text-textMuted/50 focus:outline-none focus:text-textPrimary ${
                align === 'left' ? 'text-left' : 'text-center'
              }`}
            />
          )}
        </figure>
      </div>
    </NodeViewWrapper>
  );
};

export const ImageBlock = Node.create({
  name: 'imageBlock',
  group: 'block',
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      src: { default: '' },
      alt: { default: '' },
      caption: { default: '' },
      width: { default: 85 },
      align: { default: 'center' },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-image-block]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-image-block': 'true' }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ImageBlockView);
  },
});
