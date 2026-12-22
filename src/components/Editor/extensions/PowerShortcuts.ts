import { Extension } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';
import { turnBlockInto, type TurnIntoTarget } from '../blockTransforms';

/**
 * Power-user keyboard shortcuts:
 * - Ctrl/Cmd+Shift+0..9: Convert current block (0=Text, 1=H1, 2=H2, 3=H3,
 *   4=To-do, 5=Bullet, 6=Numbered, 7=Toggle, 8=Code, 9=Quote)
 * - Ctrl/Cmd+Alt+T: Expand or collapse ALL toggle blocks on the page
 * - Tab / Shift+Tab: Nest/unnest blocks inside toggle blocks
 */
export const PowerShortcuts = Extension.create({
  name: 'powerShortcuts',
  priority: 900,

  addKeyboardShortcuts() {
    const convertShortcut = (target: TurnIntoTarget) => {
      return ({ editor }: { editor: Parameters<typeof turnBlockInto>[0] }) => {
        if (!editor.isEditable) return false;
        turnBlockInto(editor, target);
        return true;
      };
    };

    return {
      'Mod-Shift-0': convertShortcut('paragraph'),
      'Mod-Shift-1': convertShortcut('h1'),
      'Mod-Shift-2': convertShortcut('h2'),
      'Mod-Shift-3': convertShortcut('h3'),
      'Mod-Shift-4': convertShortcut('taskList'),
      'Mod-Shift-5': convertShortcut('bulletList'),
      'Mod-Shift-6': convertShortcut('orderedList'),
      'Mod-Shift-7': convertShortcut('toggle'),
      'Mod-Shift-8': convertShortcut('codeBlock'),
      'Mod-Shift-9': convertShortcut('blockquote'),

      'Mod-Alt-t': ({ editor }) => {
        const { state, view } = editor;
        const positions: Array<{ pos: number; open: boolean; attrs: Record<string, unknown> }> = [];
        state.doc.descendants((node, pos) => {
          if (node.type.name === 'toggleBlock') {
            positions.push({
              pos,
              open: Boolean(node.attrs.open),
              attrs: node.attrs,
            });
          }
          return true;
        });

        if (positions.length === 0) return false;
        // If any toggle is collapsed, expand all; otherwise collapse all.
        const anyClosed = positions.some((p) => !p.open);
        const nextOpen = anyClosed;
        const tr = state.tr;
        for (const item of positions) {
          tr.setNodeMarkup(item.pos, undefined, {
            ...item.attrs,
            open: nextOpen,
          });
        }
        view.dispatch(tr);
        return true;
      },

      Tab: ({ editor }) => {
        if (!editor.isEditable) return false;
        if (
          editor.isActive('codeBlock') ||
          editor.isActive('table') ||
          editor.isActive('listItem') ||
          editor.isActive('taskItem')
        ) {
          return false;
        }

        const { state, view } = editor;
        const { selection } = state;
        const { $from } = selection;

        // If cursor is on a block whose immediately preceding sibling is a toggleBlock,
        // move this block inside the end of that toggleBlock and ensure it is open.
        if ($from.depth < 1) return false;
        const parentDepth = $from.depth - 1;
        const indexInParent = $from.index(parentDepth);
        if (indexInParent <= 0) return false;

        const parentNode = $from.node(parentDepth);
        const prevSibling = parentNode.child(indexInParent - 1);
        if (prevSibling.type.name !== 'toggleBlock') return false;

        const currentBlockPos = $from.before($from.depth);
        const currentBlockNode = $from.node($from.depth);
        // Avoid nesting a block inside itself or turning toggleSummary into nested body
        if (currentBlockNode.type.name === 'toggleSummary') return false;

        const prevPos = currentBlockPos - prevSibling.nodeSize;
        const insertInsidePos = prevPos + prevSibling.nodeSize - 1;

        const tr = state.tr;
        // Ensure target toggle is open
        if (!prevSibling.attrs.open) {
          tr.setNodeMarkup(prevPos, undefined, {
            ...prevSibling.attrs,
            open: true,
          });
        }
        const clone = currentBlockNode.copy(currentBlockNode.content);
        tr.delete(currentBlockPos, currentBlockPos + currentBlockNode.nodeSize);
        tr.insert(insertInsidePos, clone);
        const nextCursor = Math.min(insertInsidePos + 1, tr.doc.content.size);
        tr.setSelection(TextSelection.near(tr.doc.resolve(nextCursor)));
        view.dispatch(tr.scrollIntoView());
        return true;
      },

      'Shift-Tab': ({ editor }) => {
        if (!editor.isEditable) return false;
        if (
          editor.isActive('codeBlock') ||
          editor.isActive('table') ||
          editor.isActive('listItem') ||
          editor.isActive('taskItem')
        ) {
          return false;
        }

        const { state, view } = editor;
        const { selection } = state;
        const { $from } = selection;

        // If cursor is inside a toggleBlock body (depth >= 2), lift that block right after the toggleBlock
        for (let d = $from.depth - 1; d >= 1; d--) {
          const ancestor = $from.node(d);
          if (ancestor.type.name !== 'toggleBlock') continue;

          const childDepth = d + 1;
          if ($from.depth < childDepth) return false;
          const blockNode = $from.node(childDepth);
          if (blockNode.type.name === 'toggleSummary') return false;

          // Keep toggleBlock schema valid (must have at least 1 block after toggleSummary)
          if (ancestor.childCount <= 2) return false;

          const blockPos = $from.before(childDepth);
          const togglePos = $from.before(d);
          const toggleEnd = togglePos + ancestor.nodeSize;

          const tr = state.tr;
          const clone = blockNode.copy(blockNode.content);
          const mappedEnd = toggleEnd - blockNode.nodeSize;
          tr.delete(blockPos, blockPos + blockNode.nodeSize);
          tr.insert(mappedEnd, clone);
          const nextCursor = Math.min(mappedEnd + 1, tr.doc.content.size);
          tr.setSelection(TextSelection.near(tr.doc.resolve(nextCursor)));
          view.dispatch(tr.scrollIntoView());
          return true;
        }

        return false;
      },
    };
  },
});
