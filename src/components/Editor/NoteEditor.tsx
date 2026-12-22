import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import type { ProseMirrorNode, TreeNodeMeta } from '../../../shared/types';
import { storage } from '../../storage';
import { createNoteForgeExtensions } from './editorExtensions';
import { FloatingToolbar } from './FloatingToolbar';
import { SlashMenu, type SlashCommandItem } from './SlashMenu';
import { PageLinkMenu } from './PageLinkMenu';
import { MentionMenu, type MentionSelection } from './MentionMenu';
import { TableControls } from './TableControls';
import { BlockHandle } from './BlockHandle';
import { HeadingMinimap } from './HeadingMinimap';

interface SlashState {
  open: boolean;
  query: string;
  rangeFrom: number;
  rangeTo: number;
  coords: { top: number; left: number };
}

interface PageLinkState {
  open: boolean;
  query: string;
  rangeFrom: number;
  rangeTo: number;
  coords: { top: number; left: number };
}

interface MentionState {
  open: boolean;
  query: string;
  rangeFrom: number;
  rangeTo: number;
  coords: { top: number; left: number };
}

export const NoteEditor: React.FC<{
  pageId: string;
  initialContent: ProseMirrorNode;
  treeNodes: TreeNodeMeta[];
  readOnly?: boolean;
  isPrintMode?: boolean;
  spellcheck?: boolean;
  onContentChange?: (doc: ProseMirrorNode) => void;
  onCreateDatabase?: () => void;
  editorRefOut?: React.MutableRefObject<{ focusStart: () => void } | null>;
}> = ({
  pageId,
  initialContent,
  treeNodes,
  readOnly = false,
  isPrintMode = false,
  spellcheck = true,
  onContentChange,
  onCreateDatabase,
  editorRefOut,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const loadedPageIdRef = useRef<string>(pageId);
  const suppressUpdateRef = useRef<boolean>(false);

  const [slashState, setSlashState] = useState<SlashState | null>(null);
  const [pageLinkState, setPageLinkState] = useState<PageLinkState | null>(null);
  const [mentionState, setMentionState] = useState<MentionState | null>(null);
  const [uploadingAssetBanner, setUploadingAssetBanner] = useState<string | null>(
    null
  );
  const [draggingExternalFile, setDraggingExternalFile] = useState(false);

  const extensions = useMemo(
    () => createNoteForgeExtensions({ isPrintMode }),
    [isPrintMode]
  );

  const uploadAndInsertFiles = useCallback(
    async (files: File[], edInstance: ReturnType<typeof useEditor>) => {
      if (!edInstance || files.length === 0) return;

      for (const file of files) {
        const isImage =
          file.type.startsWith('image/') ||
          /\.(png|jpe?g|gif|webp|svg)$/i.test(file.name);

        setUploadingAssetBanner(
          `Uploading ${file.name || 'image'}...`
        );
        try {
          const uploaded = await storage.uploadAsset(file);
          if (isImage) {
            edInstance
              .chain()
              .focus()
              .insertContent({
                type: 'imageBlock',
                attrs: {
                  src: uploaded.url,
                  alt: file.name.replace(/\.[^.]+$/, '') || 'Pasted image',
                  caption: '',
                  width: 85,
                  align: 'center',
                },
              })
              .run();
          } else {
            edInstance
              .chain()
              .focus()
              .insertContent({
                type: 'fileAttachment',
                attrs: {
                  url: uploaded.url,
                  filename: file.name,
                  size: uploaded.size,
                  mimeType: uploaded.mimeType,
                },
              })
              .run();
          }
        } catch (err) {
          console.error('Failed to upload pasted/dropped asset:', err);
        } finally {
          setUploadingAssetBanner(null);
        }
      }
    },
    []
  );

  const editor = useEditor({
    extensions,
    content: initialContent,
    editable: !readOnly && !isPrintMode,
    editorProps: {
      handlePaste: (_view, event) => {
        if (readOnly || isPrintMode) return false;
        const items = Array.from(event.clipboardData?.items ?? []);
        const imageFiles: File[] = [];
        for (const item of items) {
          if (item.kind === 'file' && item.type.startsWith('image/')) {
            const f = item.getAsFile();
            if (f) imageFiles.push(f);
          }
        }
        if (imageFiles.length > 0) {
          event.preventDefault();
          setTimeout(() => {
            void uploadAndInsertFiles(imageFiles, editor);
          }, 0);
          return true;
        }
        return false;
      },
      handleDrop: (_view, event, _slice, moved) => {
        if (readOnly || isPrintMode || moved) return false;
        const droppedFiles = Array.from(event.dataTransfer?.files ?? []);
        if (droppedFiles.length > 0) {
          event.preventDefault();
          void uploadAndInsertFiles(droppedFiles, editor);
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: ed }) => {
      if (!suppressUpdateRef.current && onContentChange) {
        onContentChange(ed.getJSON() as ProseMirrorNode);
      }

      if (readOnly || isPrintMode) return;

      // Detect '/' slash trigger and '[[' internal page link trigger
      const { selection } = ed.state;
      if (!selection.empty || ed.isActive('codeBlock')) {
        setSlashState(null);
        setPageLinkState(null);
        setMentionState(null);
        return;
      }

      const { $from } = selection;
      const textBefore = $from.parent.textBetween(
        0,
        $from.parentOffset,
        undefined,
        '\ufffc'
      );

      // Check '[[' trigger first
      const linkMatch = textBefore.match(/\[\[([^\][\n]{0,40})$/);
      if (linkMatch) {
        const query = linkMatch[1];
        const rangeTo = selection.from;
        const rangeFrom = rangeTo - linkMatch[0].length;
        const coords = ed.view.coordsAtPos(rangeFrom);
        setSlashState(null);
        setMentionState(null);
        setPageLinkState({
          open: true,
          query,
          rangeFrom,
          rangeTo,
          coords: { top: coords.bottom, left: coords.left },
        });
        return;
      } else {
        setPageLinkState(null);
      }

      // Check '@' mention trigger (at start of block or after whitespace)
      const mentionMatch = textBefore.match(/(?:^|\s)@([a-zA-Z0-9 _-]{0,30})$/);
      if (mentionMatch) {
        const query = mentionMatch[1];
        const rangeTo = selection.from;
        const rangeFrom = rangeTo - (query.length + 1);
        const coords = ed.view.coordsAtPos(rangeFrom);
        setSlashState(null);
        setMentionState({
          open: true,
          query,
          rangeFrom,
          rangeTo,
          coords: { top: coords.bottom, left: coords.left },
        });
        return;
      } else {
        setMentionState(null);
      }

      // Check '/' trigger at start of block or after space
      const slashMatch = textBefore.match(/(?:^|\s)\/([a-zA-Z0-9+#-]{0,24})$/);
      if (slashMatch) {
        const query = slashMatch[1];
        const rangeTo = selection.from;
        const slashTokenLen = query.length + 1; // '/' + query
        const rangeFrom = rangeTo - slashTokenLen;
        const coords = ed.view.coordsAtPos(rangeFrom);
        setSlashState({
          open: true,
          query,
          rangeFrom,
          rangeTo,
          coords: { top: coords.bottom, left: coords.left },
        });
      } else {
        setSlashState(null);
      }
    },
    onSelectionUpdate: ({ editor: ed }) => {
      if (!ed.state.selection.empty) {
        setSlashState(null);
        setPageLinkState(null);
        setMentionState(null);
      }
    },
  });

  // Sync dynamic readOnly / Lock page state to live TipTap instance
  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!readOnly && !isPrintMode);
  }, [editor, readOnly, isPrintMode]);

  // Sync spellcheck setting to live ProseMirror editable DOM
  useEffect(() => {
    if (!editor) return;
    editor.view.dom.setAttribute('spellcheck', spellcheck ? 'true' : 'false');
  }, [editor, spellcheck]);

  // Load new page content cleanly whenever active pageId changes
  useEffect(() => {
    if (!editor) return;
    if (loadedPageIdRef.current !== pageId) {
      loadedPageIdRef.current = pageId;
      suppressUpdateRef.current = true;
      editor.commands.setContent(initialContent, false);
      setSlashState(null);
      setPageLinkState(null);
      setMentionState(null);
      suppressUpdateRef.current = false;
    }
  }, [editor, pageId, initialContent]);

  useEffect(() => {
    if (!editorRefOut) return;
    editorRefOut.current = {
      focusStart: () => {
        editor?.commands.focus('start');
      },
    };
  }, [editor, editorRefOut]);

  const handleSelectSlashCommand = (item: SlashCommandItem) => {
    if (!editor) return;
    if (slashState && slashState.rangeTo > slashState.rangeFrom) {
      editor
        .chain()
        .focus()
        .deleteRange({ from: slashState.rangeFrom, to: slashState.rangeTo })
        .run();
    }
    const lastCoords = slashState?.coords ?? { top: 200, left: 300 };
    setSlashState(null);

    item.execute(
      editor,
      () => {
        const pos = editor.state.selection.from;
        setPageLinkState({
          open: true,
          query: '',
          rangeFrom: pos,
          rangeTo: pos,
          coords: lastCoords,
        });
      },
      onCreateDatabase
    );
  };

  const handleSelectPageLink = (targetPage: TreeNodeMeta) => {
    if (!editor || !pageLinkState) return;
    const chain = editor.chain().focus();
    if (pageLinkState.rangeTo > pageLinkState.rangeFrom) {
      chain.deleteRange({
        from: pageLinkState.rangeFrom,
        to: pageLinkState.rangeTo,
      });
    }
    chain
      .insertContent([
        {
          type: 'pageLink',
          attrs: {
            pageId: targetPage.id,
            fallbackTitle: targetPage.title || 'Untitled',
          },
        },
        { type: 'text', text: ' ' },
      ])
      .run();
    setPageLinkState(null);
  };

  const handleSelectMention = (sel: MentionSelection) => {
    if (!editor || !mentionState) return;
    const chain = editor.chain().focus();
    if (mentionState.rangeTo > mentionState.rangeFrom) {
      chain.deleteRange({
        from: mentionState.rangeFrom,
        to: mentionState.rangeTo,
      });
    }
    if (sel.kind === 'date') {
      chain
        .insertContent([
          {
            type: 'dateMention',
            attrs: {
              isoDate: sel.isoDate,
              reminder: sel.reminder,
            },
          },
          { type: 'text', text: ' ' },
        ])
        .run();
    } else {
      chain
        .insertContent([
          {
            type: 'pageLink',
            attrs: {
              pageId: sel.page.id,
              fallbackTitle: sel.page.title || 'Untitled',
            },
          },
          { type: 'text', text: ' ' },
        ])
        .run();
    }
    setMentionState(null);
  };

  if (!editor) return null;

  return (
    <div
      ref={containerRef}
      className="noteforge-editor relative"
      onDragOver={(e) => {
        if (readOnly || isPrintMode) return;
        if (e.dataTransfer?.types?.includes('Files')) {
          e.preventDefault();
          if (!draggingExternalFile) setDraggingExternalFile(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) {
          setDraggingExternalFile(false);
        }
      }}
      onDrop={() => {
        if (draggingExternalFile) setDraggingExternalFile(false);
      }}
    >
      {draggingExternalFile && !readOnly && !isPrintMode && (
        <div className="no-print pointer-events-none fixed inset-x-0 bottom-6 flex justify-center z-50">
          <div className="px-4 py-2 rounded-lg notion-popover border border-accent text-xs font-medium text-accent shadow-lg">
            Drop file anywhere to attach offline
          </div>
        </div>
      )}

      {uploadingAssetBanner && !isPrintMode && (
        <div className="no-print mb-3 px-3.5 py-2 rounded-xl bg-accent/15 border border-accent/30 text-xs text-accent font-medium animate-pulse">
          {uploadingAssetBanner}
        </div>
      )}

      {!isPrintMode && (
        <FloatingToolbar editor={editor} containerRef={containerRef} />
      )}
      {!isPrintMode && <HeadingMinimap editor={editor} />}

      {!readOnly && !isPrintMode && (
        <>
          <TableControls editor={editor} containerRef={containerRef} />
          <BlockHandle
            editor={editor}
            containerRef={containerRef}
            onOpenSlashAtCoords={(coords) => {
              const pos = editor.state.selection.from;
              setSlashState({
                open: true,
                query: '',
                rangeFrom: pos,
                rangeTo: pos,
                coords,
              });
            }}
          />
        </>
      )}

      <EditorContent editor={editor} />

      {slashState?.open && !readOnly && !isPrintMode && (
        <SlashMenu
          query={slashState.query}
          coords={slashState.coords}
          onSelect={handleSelectSlashCommand}
          onClose={() => setSlashState(null)}
        />
      )}

      {pageLinkState?.open && !readOnly && !isPrintMode && (
        <PageLinkMenu
          query={pageLinkState.query}
          pages={treeNodes}
          coords={pageLinkState.coords}
          onSelect={handleSelectPageLink}
          onClose={() => setPageLinkState(null)}
        />
      )}

      {mentionState?.open && !readOnly && !isPrintMode && (
        <MentionMenu
          query={mentionState.query}
          pages={treeNodes}
          coords={mentionState.coords}
          onSelect={handleSelectMention}
          onClose={() => setMentionState(null)}
        />
      )}
    </div>
  );
};
