import type { PageTemplate } from '../../shared/types';

export const BUILT_IN_TEMPLATES: PageTemplate[] = [
  {
    id: 'builtin:lecture-notes',
    name: 'Lecture Notes',
    description: 'Structured STEM notes with key takeaway callout, KaTeX equation, code block, and review checklist.',
    icon: 'eng:book:blue',
    isBuiltIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    content: {
      type: 'doc',
      content: [
        {
          type: 'calloutBlock',
          attrs: { icon: '📘', showIcon: true, variant: 'blue' },
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: 'Topic summary: summarize the main concept from this lecture in 1–2 sentences.' }],
            },
          ],
        },
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'Core Concepts' }],
        },
        {
          type: 'bulletList',
          content: [
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Key definition or theorem' }] }] },
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Assumptions and edge cases' }] }] },
          ],
        },
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'Key Equation' }],
        },
        {
          type: 'mathBlock',
          attrs: { latex: 'f(n) = \\mathcal{O}(n \\log n)' },
        },
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'Example Implementation' }],
        },
        {
          type: 'codeBlock',
          attrs: { language: 'python', showLineNumbers: true },
          content: [{ type: 'text', text: 'def solve(items):\n  return sorted(items)' }],
        },
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'Review Checklist' }],
        },
        {
          type: 'taskList',
          content: [
            { type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Derive equation from scratch' }] }] },
            { type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Work through 2 practice problems' }] }] },
          ],
        },
      ],
    },
  },
  {
    id: 'builtin:bug-log',
    name: 'Bug / Project Log',
    description: 'Track issues, reproduction steps, root cause analysis, and fix verification.',
    icon: 'eng:alert:red',
    isBuiltIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    content: {
      type: 'doc',
      content: [
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                { type: 'tableHeader', attrs: { textAlign: 'left' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Status' }] }] },
                { type: 'tableHeader', attrs: { textAlign: 'left' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Priority' }] }] },
                { type: 'tableHeader', attrs: { textAlign: 'left' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Area' }] }] },
              ],
            },
            {
              type: 'tableRow',
              content: [
                { type: 'tableCell', attrs: { textAlign: 'left' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Investigating' }] }] },
                { type: 'tableCell', attrs: { textAlign: 'left' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Medium' }] }] },
                { type: 'tableCell', attrs: { textAlign: 'left' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Frontend / API' }] }] },
              ],
            },
          ],
        },
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'Steps to Reproduce' }],
        },
        {
          type: 'orderedList',
          content: [
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Open the affected view' }] }] },
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Trigger the action' }] }] },
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Observe unexpected behavior' }] }] },
          ],
        },
        {
          type: 'toggleBlock',
          attrs: { open: true, level: 0 },
          content: [
            { type: 'toggleSummary', content: [{ type: 'text', text: 'Root Cause Notes' }] },
            { type: 'paragraph', content: [{ type: 'text', text: 'Document findings, stack traces, or logs here.' }] },
          ],
        },
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'Verification' }],
        },
        {
          type: 'taskList',
          content: [
            { type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Fix implemented' }] }] },
            { type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Regression test added' }] }] },
          ],
        },
      ],
    },
  },
  {
    id: 'builtin:meeting-notes',
    name: 'Meeting Notes',
    description: 'Clean agenda, key decisions callout, and assignable action items.',
    icon: 'eng:calendar:green',
    isBuiltIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    content: {
      type: 'doc',
      content: [
        {
          type: 'calloutBlock',
          attrs: { icon: '📌', showIcon: true, variant: 'gray' },
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: 'Date: • Attendees: • Goal:' }],
            },
          ],
        },
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'Agenda' }],
        },
        {
          type: 'bulletList',
          content: [
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Updates & blockers' }] }] },
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Open decisions' }] }] },
          ],
        },
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'Key Decisions' }],
        },
        {
          type: 'blockquote',
          content: [
            { type: 'paragraph', content: [{ type: 'text', text: 'Capture agreed-upon decisions here.' }] },
          ],
        },
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'Action Items' }],
        },
        {
          type: 'taskList',
          content: [
            { type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Follow up on next milestone' }] }] },
          ],
        },
      ],
    },
  },
  {
    id: 'builtin:study-guide',
    name: 'Blank Study Guide',
    description: 'Table of contents, topic outline, collapsible Q&A toggles, and exam summary.',
    icon: 'eng:target:purple',
    isBuiltIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    content: {
      type: 'doc',
      content: [
        { type: 'tableOfContents' },
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'High-Yield Summary' }],
        },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Outline the core concepts to memorize before the exam.' }],
        },
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'Practice Questions' }],
        },
        {
          type: 'toggleBlock',
          attrs: { open: false, level: 0 },
          content: [
            { type: 'toggleSummary', content: [{ type: 'text', text: 'Question 1: Click to reveal answer' }] },
            { type: 'paragraph', content: [{ type: 'text', text: 'Write the detailed explanation or proof here.' }] },
          ],
        },
      ],
    },
  },
];
