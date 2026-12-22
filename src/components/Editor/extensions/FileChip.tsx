import React, { useRef, useState } from 'react';
import { mergeAttributes, Node } from '@tiptap/core';
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import {
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileArchive,
  FileAudio,
  FileCode,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Loader2,
  Paperclip,
  Presentation,
  Trash2,
} from 'lucide-react';
import { storage, useResolvedAssetUrl } from '../../../storage';
import { useWorkspaceContext } from '../../../context/WorkspaceContext';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const FileChipView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  deleteNode,
  editor,
}) => {
  const { isPrintMode } = useWorkspaceContext();
  const url = String(node.attrs.url || '');
  const resolvedUrl = useResolvedAssetUrl(url);
  const filename = String(node.attrs.filename || '');
  const size = Number(node.attrs.size || 0);
  const mimeType = String(node.attrs.mimeType || '');

  const [uploading, setUploading] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleUpload = async (file: File) => {
    setUploading(true);
    try {
      const saved = await storage.uploadAsset(file);
      updateAttributes({
        url: saved.url,
        filename: file.name,
        size: saved.size,
        mimeType: saved.mimeType,
      });
    } catch (err) {
      console.error('File attachment upload failed:', err);
    } finally {
      setUploading(false);
    }
  };

  if (!url && !isPrintMode) {
    return (
      <NodeViewWrapper data-file-attachment-empty="true" className="my-2.5">
        <div
          contentEditable={false}
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) void handleUpload(f);
          }}
          className="flex items-center justify-between px-4 py-3 rounded-lg border border-dashed border-borderStrong bg-elevated/50 hover:bg-hover/70 cursor-pointer transition"
        >
          <div className="flex items-center gap-3">
            {uploading ? (
              <Loader2 className="w-4 h-4 text-accent animate-spin" />
            ) : (
              <Paperclip className="w-4 h-4 text-textSecondary" />
            )}
            <div>
              <div className="text-xs font-medium text-textPrimary">
                {uploading
                  ? 'Saving file to offline storage...'
                  : 'Click or drop a file to attach (.pdf, .pptx, .zip, .mp3, etc.)'}
              </div>
              <div className="text-[11px] text-textMuted">
                Stored offline in Local Disk or Browser IndexedDB
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              deleteNode();
            }}
            className="p-1.5 rounded-md text-textMuted hover:text-[var(--notion-text-red)] hover:bg-hover transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleUpload(f);
            }}
          />
        </div>
      </NodeViewWrapper>
    );
  }

  if (!url) return null;

  const effectiveSrc = resolvedUrl || url;
  const ext = (filename.split('.').pop() || 'FILE').toUpperCase().slice(0, 6);
  const isPdf = ext === 'PDF' || mimeType === 'application/pdf';
  const isAudio =
    ['MP3', 'WAV', 'OGG', 'M4A', 'FLAC', 'AAC'].includes(ext) ||
    mimeType.startsWith('audio/');
  const isVideo =
    ['MP4', 'WEBM', 'MOV', 'MKV'].includes(ext) ||
    mimeType.startsWith('video/');
  const isPresentation = ['PPT', 'PPTX', 'KEY', 'ODP'].includes(ext);
  const isSpreadsheet = ['CSV', 'XLS', 'XLSX', 'ODS'].includes(ext);
  const isArchive = ['ZIP', 'TAR', 'GZ', '7Z', 'RAR'].includes(ext);
  const isCode = [
    'C',
    'H',
    'CPP',
    'M',
    'PY',
    'JS',
    'TS',
    'TSX',
    'SQL',
    'JSON',
    'HTML',
    'CSS',
  ].includes(ext);

  const badgeTone = isPdf
    ? 'red'
    : isAudio
    ? 'purple'
    : isPresentation
    ? 'orange'
    : isSpreadsheet
    ? 'green'
    : isCode
    ? 'blue'
    : isArchive
    ? 'yellow'
    : 'gray';

  const IconComp = isAudio
    ? FileAudio
    : isVideo
    ? FileVideo
    : isPresentation
    ? Presentation
    : isSpreadsheet
    ? FileSpreadsheet
    : isArchive
    ? FileArchive
    : isCode
    ? FileCode
    : FileText;

  return (
    <NodeViewWrapper
      data-file-attachment="true"
      data-file-ext={ext}
      className="noteforge-file-chip noteforge-avoid-break my-2.5"
    >
      <div
        contentEditable={false}
        className="group/chip rounded-lg border border-borderSubtle bg-elevated/50 hover:border-borderStrong overflow-hidden transition select-none"
      >
        <div
          onClick={() => {
            if (isPrintMode) return;
            if (isPdf) {
              setPreviewOpen((prev) => !prev);
            } else if (!isAudio && effectiveSrc) {
              window.open(effectiveSrc, '_blank', 'noopener,noreferrer');
            }
          }}
          className={`flex items-center justify-between gap-3 px-3 py-2.5 transition ${
            isPrintMode || isAudio ? '' : 'hover:bg-hover/60 cursor-pointer'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              style={{
                backgroundColor: `var(--notion-highlight-${badgeTone})`,
                color: `var(--notion-text-${badgeTone})`,
              }}
              className="w-9 h-9 rounded-md flex flex-col items-center justify-center shrink-0"
            >
              <IconComp className="w-4 h-4" />
              <span className="text-[8px] font-mono font-bold leading-none mt-0.5">
                {ext}
              </span>
            </div>

            <div className="min-w-0">
              <div className="text-xs font-medium text-textPrimary truncate">
                {filename || 'Attached File'}
              </div>
              <div className="text-[11px] text-textMuted flex items-center gap-1.5">
                <span>{formatBytes(size)}</span>
                <span>•</span>
                <span>Offline attachment</span>
              </div>
            </div>
          </div>

          {!isPrintMode && (
            <div className="no-print flex items-center gap-1 shrink-0">
              {isPdf && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPreviewOpen((prev) => !prev);
                  }}
                  title={previewOpen ? 'Hide PDF preview' : 'Preview PDF inline'}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] transition ${
                    previewOpen
                      ? 'bg-accent/15 text-accent font-medium'
                      : 'text-textSecondary hover:text-textPrimary hover:bg-hover'
                  }`}
                >
                  {previewOpen ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Hide</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Preview</span>
                    </>
                  )}
                </button>
              )}
              <a
                href={effectiveSrc}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                title="Open in new browser tab"
                className="p-1.5 rounded-md text-textSecondary hover:text-textPrimary hover:bg-hover transition"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <a
                href={effectiveSrc}
                download={filename}
                onClick={(e) => e.stopPropagation()}
                title="Download file"
                className="p-1.5 rounded-md text-textSecondary hover:text-textPrimary hover:bg-hover transition"
              >
                <Download className="w-3.5 h-3.5" />
              </a>
              {editor.isEditable && (
                <button
                  type="button"
                  title="Remove attachment"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteNode();
                  }}
                  className="opacity-0 group-hover/chip:opacity-100 p-1.5 rounded-md text-textMuted hover:text-[var(--notion-text-red)] hover:bg-hover transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Inline Audio Player */}
        {isAudio && !isPrintMode && (
          <div className="no-print px-3 pb-2.5 pt-0.5 border-t border-borderSubtle/60 bg-canvas/40">
            <audio
              controls
              preload="metadata"
              src={effectiveSrc}
              className="w-full h-8 mt-1.5"
            />
          </div>
        )}

        {/* Inline PDF Preview Drawer */}
        {isPdf && previewOpen && !isPrintMode && (
          <div className="no-print border-t border-borderSubtle bg-white">
            <iframe
              src={effectiveSrc}
              title={`Preview: ${filename}`}
              className="w-full h-[460px] border-0"
            />
          </div>
        )}
      </div>
    </NodeViewWrapper>
  );
};

export const FileChip = Node.create({
  name: 'fileAttachment',
  group: 'block',
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      url: { default: '' },
      filename: { default: '' },
      size: { default: 0 },
      mimeType: { default: 'application/octet-stream' },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-file-attachment]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-file-attachment': 'true' }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(FileChipView);
  },
});
