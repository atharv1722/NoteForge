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
  FileArchive,
  FileCode,
  FileText,
  Loader2,
  Paperclip,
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
      <NodeViewWrapper className="my-2.5">
        <div
          contentEditable={false}
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) void handleUpload(f);
          }}
          className="flex items-center justify-between px-4 py-3 rounded-xl border border-dashed border-borderStrong bg-elevated/60 hover:bg-hover/70 cursor-pointer transition"
        >
          <div className="flex items-center gap-3">
            {uploading ? (
              <Loader2 className="w-5 h-5 text-accent animate-spin" />
            ) : (
              <Paperclip className="w-5 h-5 text-accent" />
            )}
            <div>
              <div className="text-sm font-medium text-textPrimary">
                {uploading
                  ? 'Saving file into ./workspace_data/assets/...'
                  : 'Attach a local PDF, lecture handout, MATLAB .m, or C reference file'}
              </div>
              <div className="text-xs text-textMuted">
                Stored offline on disk inside ./workspace_data/assets/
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

  const ext = (filename.split('.').pop() || 'FILE').toUpperCase().slice(0, 6);
  const isPdf = ext === 'PDF' || mimeType.includes('pdf');
  const isArchive = ['ZIP', 'TAR', 'GZ', '7Z'].includes(ext);
  const isCode = ['C', 'H', 'CPP', 'M', 'PY', 'JS', 'TS', 'SQL', 'JSON'].includes(ext);

  const badgeColors = isPdf
    ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
    : isCode
    ? 'bg-sky-500/15 text-sky-400 border-sky-500/30'
    : isArchive
    ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
    : 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30';

  const IconComp = isArchive ? FileArchive : isCode ? FileCode : FileText;

  return (
    <NodeViewWrapper className="noteforge-file-chip noteforge-avoid-break my-2.5">
      <div
        contentEditable={false}
        onClick={() => {
          if (!isPrintMode && (resolvedUrl || url)) {
            window.open(resolvedUrl || url, '_blank', 'noopener,noreferrer');
          }
        }}
        className="group/chip flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-borderSubtle bg-elevated/80 hover:bg-hover hover:border-borderStrong cursor-pointer transition select-none"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-lg border flex flex-col items-center justify-center shrink-0 ${badgeColors}`}
          >
            <IconComp className="w-4 h-4" />
            <span className="text-[9px] font-mono font-bold leading-none mt-0.5">
              {ext}
            </span>
          </div>

          <div className="min-w-0">
            <div className="text-sm font-medium text-textPrimary truncate">
              {filename || 'Attached File'}
            </div>
            <div className="text-xs text-textMuted flex items-center gap-2">
              <span>{formatBytes(size)}</span>
              <span>•</span>
              <span>Local offline asset</span>
            </div>
          </div>
        </div>

        {!isPrintMode && (
          <div className="no-print flex items-center gap-1 shrink-0">
            <a
              href={resolvedUrl || url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              title="Open in new browser tab"
              className="p-1.5 rounded-lg text-textSecondary hover:text-textPrimary hover:bg-canvas/60 transition"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
            <a
              href={resolvedUrl || url}
              download={filename}
              onClick={(e) => e.stopPropagation()}
              title="Download file"
              className="p-1.5 rounded-lg text-textSecondary hover:text-textPrimary hover:bg-canvas/60 transition"
            >
              <Download className="w-4 h-4" />
            </a>
            {editor.isEditable && (
              <button
                type="button"
                title="Remove attachment"
                onClick={(e) => {
                  e.stopPropagation();
                  deleteNode();
                }}
                className="opacity-0 group-hover/chip:opacity-100 p-1.5 rounded-lg text-textMuted hover:text-rose-400 hover:bg-rose-500/15 transition"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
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
