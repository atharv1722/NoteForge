import type { Editor } from '@tiptap/react';
import { TextSelection } from '@tiptap/pm/state';

export type TurnIntoTarget =
  | 'paragraph'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'toggle'
  | 'bulletList'
  | 'orderedList'
  | 'taskList'
  | 'blockquote'
  | 'callout'
  | 'codeBlock';

export const TURN_INTO_OPTIONS: Array<{
  id: TurnIntoTarget;
  label: string;
  shortLabel: string;
}> = [
  { id: 'paragraph', label: 'Text', shortLabel: 'Text' },
  { id: 'h1', label: 'Heading 1', shortLabel: 'H1' },
  { id: 'h2', label: 'Heading 2', shortLabel: 'H2' },
  { id: 'h3', label: 'Heading 3', shortLabel: 'H3' },
  { id: 'toggle', label: 'Toggle list', shortLabel: 'Toggle' },
  { id: 'bulletList', label: 'Bulleted list', shortLabel: 'Bulleted' },
  { id: 'orderedList', label: 'Numbered list', shortLabel: 'Numbered' },
  { id: 'taskList', label: 'To-do list', shortLabel: 'To-do' },
  { id: 'blockquote', label: 'Quote', shortLabel: 'Quote' },
  { id: 'callout', label: 'Callout', shortLabel: 'Callout' },
  { id: 'codeBlock', label: 'Code', shortLabel: 'Code' },
];

export function getActiveTurnIntoLabel(editor: Editor): string {
  if (editor.isActive('heading', { level: 1 })) return 'Heading 1';
  if (editor.isActive('heading', { level: 2 })) return 'Heading 2';
  if (editor.isActive('heading', { level: 3 })) return 'Heading 3';
  if (editor.isActive('toggleBlock')) return 'Toggle';
  if (editor.isActive('bulletList')) return 'Bulleted list';
  if (editor.isActive('orderedList')) return 'Numbered list';
  if (editor.isActive('taskList')) return 'To-do list';
  if (editor.isActive('blockquote')) return 'Quote';
  if (editor.isActive('calloutBlock')) return 'Callout';
  if (editor.isActive('codeBlock')) return 'Code';
  return 'Text';
}

/**
 * Turns the block at `blockPos` (if provided) or the current selection's block into `target`.
 */
export function turnBlockInto(
  editor: Editor,
  target: TurnIntoTarget,
  blockPos?: number
): void {
  const { state, view } = editor;

  // If targeting a specific top-level block position, select inside it first
  if (typeof blockPos === 'number') {
    const node = state.doc.nodeAt(blockPos);
    if (!node) return;

    // Handle direct node replacements for custom container blocks
    if (target === 'toggle') {
      const text = node.textContent || '';
      const summary = state.schema.nodes.toggleSummary.create(
        undefined,
        text ? state.schema.text(text) : undefined
      );
      const body = state.schema.nodes.paragraph.create();
      const toggle = state.schema.nodes.toggleBlock.create(
        { open: true, level: 0 },
        [summary, body]
      );
      const tr = state.tr.replaceWith(blockPos, blockPos + node.nodeSize, toggle);
      tr.setSelection(TextSelection.create(tr.doc, blockPos + 2));
      view.dispatch(tr);
      view.focus();
      return;
    }

    if (target === 'callout') {
      const text = node.textContent || '';
      const p = state.schema.nodes.paragraph.create(
        undefined,
        text ? state.schema.text(text) : undefined
      );
      const callout = state.schema.nodes.calloutBlock.create(
        { icon: '💡', showIcon: true, variant: 'gray' },
        [p]
      );
      const tr = state.tr.replaceWith(blockPos, blockPos + node.nodeSize, callout);
      tr.setSelection(TextSelection.create(tr.doc, blockPos + 2));
      view.dispatch(tr);
      view.focus();
      return;
    }

    if (target === 'codeBlock') {
      const text = node.textContent || '';
      const code = state.schema.nodes.codeBlock.create(
        { language: 'plaintext', showLineNumbers: true },
        text ? state.schema.text(text) : undefined
      );
      const tr = state.tr.replaceWith(blockPos, blockPos + node.nodeSize, code);
      tr.setSelection(TextSelection.create(tr.doc, blockPos + 1));
      view.dispatch(tr);
      view.focus();
      return;
    }

    // If current node is a custom container (toggleBlock / calloutBlock), unwrap text cleanly
    if (
      node.type.name === 'toggleBlock' ||
      node.type.name === 'calloutBlock' ||
      node.type.name === 'codeBlock'
    ) {
      const text = node.textContent || '';
      const p = state.schema.nodes.paragraph.create(
        undefined,
        text ? state.schema.text(text) : undefined
      );
      const tr = state.tr.replaceWith(blockPos, blockPos + node.nodeSize, p);
      tr.setSelection(TextSelection.create(tr.doc, blockPos + 1));
      view.dispatch(tr);
    } else {
      // Move selection into the block so standard TipTap commands act on it
      const innerPos = Math.min(blockPos + 1, state.doc.content.size);
      const resolved = state.doc.resolve(innerPos);
      const sel = TextSelection.near(resolved);
      view.dispatch(state.tr.setSelection(sel));
    }
  } else {
    // Selection-based conversion for toggle / callout
    if (target === 'toggle') {
      const { $from } = editor.state.selection;
      const topPos = $from.before(1);
      const topNode = editor.state.doc.nodeAt(topPos);
      if (topNode) {
        turnBlockInto(editor, 'toggle', topPos);
        return;
      }
    }
    if (target === 'callout') {
      const { $from } = editor.state.selection;
      const topPos = $from.before(1);
      const topNode = editor.state.doc.nodeAt(topPos);
      if (topNode) {
        turnBlockInto(editor, 'callout', topPos);
        return;
      }
    }
  }

  const chain = editor.chain().focus();
  switch (target) {
    case 'paragraph':
      chain.clearNodes().setParagraph().run();
      break;
    case 'h1':
      chain.clearNodes().setHeading({ level: 1 }).run();
      break;
    case 'h2':
      chain.clearNodes().setHeading({ level: 2 }).run();
      break;
    case 'h3':
      chain.clearNodes().setHeading({ level: 3 }).run();
      break;
    case 'bulletList':
      chain.toggleBulletList().run();
      break;
    case 'orderedList':
      chain.toggleOrderedList().run();
      break;
    case 'taskList':
      chain.toggleTaskList().run();
      break;
    case 'blockquote':
      chain.toggleBlockquote().run();
      break;
    case 'codeBlock':
      chain.setCodeBlock({ language: 'plaintext' }).run();
      break;
    default:
      break;
  }
}
