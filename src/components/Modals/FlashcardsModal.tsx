import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Layers,
  RotateCw,
  Shuffle,
  X,
} from 'lucide-react';
import type { ProseMirrorNode } from '../../../shared/types';

export interface FlashcardItem {
  id: string;
  front: string;
  back: string;
  source: 'toggle' | 'heading' | 'qa';
}

function extractNodePlainText(node: ProseMirrorNode | undefined): string {
  if (!node) return '';
  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'inlineMath') return String(node.attrs?.latex ?? '');
  if (node.type === 'mathBlock') return String(node.attrs?.latex ?? '');
  if (node.type === 'hardBreak') return '\n';
  if (!node.content) return '';
  const sep =
    node.type === 'doc' ||
    node.type === 'bulletList' ||
    node.type === 'orderedList' ||
    node.type === 'taskList'
      ? '\n'
      : '';
  return node.content
    .map((child) => {
      const txt = extractNodePlainText(child);
      if (child.type === 'listItem' || child.type === 'taskItem') {
        return `• ${txt.trim()}`;
      }
      return txt;
    })
    .filter((s) => s.length > 0)
    .join(sep);
}

/**
 * Parses a page's ProseMirror doc into study flashcards from:
 * 1. Toggle blocks (summary -> front, body -> back)
 * 2. Q:/A: paragraph pairs
 * 3. H2 sections (heading -> front, content until next H1/H2 -> back)
 */
export function extractFlashcardsFromDoc(
  doc: ProseMirrorNode | undefined
): FlashcardItem[] {
  const cards: FlashcardItem[] = [];
  const topBlocks = doc?.content ?? [];
  let counter = 0;

  const pushCard = (
    front: string,
    back: string,
    source: FlashcardItem['source']
  ) => {
    const f = front.trim();
    const b = back.trim();
    if (!f || !b) return;
    cards.push({ id: `fc_${counter++}`, front: f, back: b, source });
  };

  // 1. Walk recursively for toggle blocks
  const walkToggles = (node: ProseMirrorNode | undefined) => {
    if (!node) return;
    if (node.type === 'toggleBlock' && node.content && node.content.length >= 2) {
      const summary = node.content.find((c) => c.type === 'toggleSummary');
      const bodyNodes = node.content.filter((c) => c.type !== 'toggleSummary');
      const front = extractNodePlainText(summary);
      const back = bodyNodes
        .map((bn) => extractNodePlainText(bn))
        .filter((s) => s.trim())
        .join('\n\n');
      pushCard(front, back, 'toggle');
    }
    if (node.content) {
      for (const child of node.content) {
        walkToggles(child);
      }
    }
  };
  walkToggles(doc);

  // 2. Scan top-level Q:/A: pairs & H2 sections
  let pendingQ: string | null = null;
  let currentH2: string | null = null;
  let currentH2Body: string[] = [];

  const flushH2 = () => {
    if (currentH2 && currentH2Body.length > 0) {
      pushCard(currentH2, currentH2Body.join('\n\n'), 'heading');
    }
    currentH2 = null;
    currentH2Body = [];
  };

  for (const block of topBlocks) {
    if (block.type === 'heading') {
      const lvl = Number(block.attrs?.level ?? 1);
      const txt = extractNodePlainText(block).trim();
      if (lvl <= 2) {
        flushH2();
        if (lvl === 2 && txt) {
          currentH2 = txt;
        }
      } else if (currentH2 && txt) {
        currentH2Body.push(txt);
      }
      pendingQ = null;
      continue;
    }

    if (block.type === 'toggleBlock') {
      continue;
    }

    const txt = extractNodePlainText(block).trim();
    if (!txt) continue;

    // Check inline "Q: ... A: ..." or multi-line "Q:" then "A:"
    const inlineQa = txt.match(/^Q:\s*([\s\S]+?)\n+A:\s*([\s\S]+)$/i);
    if (inlineQa) {
      pushCard(inlineQa[1], inlineQa[2], 'qa');
      pendingQ = null;
      continue;
    }
    const qMatch = txt.match(/^Q:\s*(.+)$/i);
    if (qMatch) {
      pendingQ = qMatch[1];
      continue;
    }
    const aMatch = txt.match(/^A:\s*(.+)$/i);
    if (aMatch && pendingQ) {
      pushCard(pendingQ, aMatch[1], 'qa');
      pendingQ = null;
      continue;
    }

    if (currentH2) {
      currentH2Body.push(txt);
    }
  }
  flushH2();

  return cards;
}

export const FlashcardsModal: React.FC<{
  open: boolean;
  pageTitle: string;
  content?: ProseMirrorNode;
  onClose: () => void;
}> = ({ open, pageTitle, content, onClose }) => {
  const sourceCards = useMemo(
    () => (open ? extractFlashcardsFromDoc(content) : []),
    [open, content]
  );

  const [deck, setDeck] = useState<FlashcardItem[]>([]);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [masteredIds, setMasteredIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!open) return;
    setDeck(sourceCards);
    setIndex(0);
    setFlipped(false);
    setMasteredIds(new Set());
  }, [open, sourceCards]);

  const current = deck[index] ?? null;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === ' ' && deck.length > 0) {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key === 'ArrowRight' && deck.length > 0) {
        e.preventDefault();
        setFlipped(false);
        setIndex((i) => (i + 1) % deck.length);
      } else if (e.key === 'ArrowLeft' && deck.length > 0) {
        e.preventDefault();
        setFlipped(false);
        setIndex((i) => (i - 1 + deck.length) % deck.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, deck.length, onClose]);

  if (!open) return null;

  const handleShuffle = () => {
    const copy = [...deck];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    setDeck(copy);
    setIndex(0);
    setFlipped(false);
  };

  const handleGotIt = () => {
    if (!current) return;
    const nextMastered = new Set(masteredIds);
    nextMastered.add(current.id);
    setMasteredIds(nextMastered);
    setFlipped(false);
    setIndex((i) => (i + 1) % deck.length);
  };

  const handleAgain = () => {
    if (!current) return;
    const nextMastered = new Set(masteredIds);
    nextMastered.delete(current.id);
    setMasteredIds(nextMastered);
    // Re-queue slightly later in the deck if more than 1 card
    if (deck.length > 1) {
      const copy = [...deck];
      const [card] = copy.splice(index, 1);
      const insertAt = Math.min(copy.length, index + 2);
      copy.splice(insertAt, 0, card);
      setDeck(copy);
      setIndex(Math.min(index, copy.length - 1));
    }
    setFlipped(false);
  };

  const masteredPct =
    deck.length > 0 ? Math.round((masteredIds.size / deck.length) * 100) : 0;

  return (
    <div
      onClick={onClose}
      className="no-print fixed inset-0 z-50 bg-black/60 flex items-center justify-center px-4 select-none"
    >
      <div
        data-flashcards-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="nf-modal-in w-full max-w-xl rounded-2xl notion-popover p-6 space-y-5 text-textPrimary"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Layers className="w-4 h-4 text-accent shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold truncate">
                Flashcards — {pageTitle || 'Untitled'}
              </h2>
              {deck.length > 0 && (
                <div className="text-[11px] text-textMuted">
                  Card {index + 1} of {deck.length} • {masteredIds.size} mastered ({masteredPct}%)
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {deck.length > 1 && (
              <button
                type="button"
                onClick={handleShuffle}
                title="Shuffle deck"
                className="p-1.5 rounded-md hover:bg-hover text-textSecondary hover:text-textPrimary transition"
              >
                <Shuffle className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close flashcards"
              className="p-1.5 rounded-md hover:bg-hover text-textMuted hover:text-textPrimary transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Empty State */}
        {deck.length === 0 ? (
          <div className="py-10 text-center space-y-2 border border-dashed border-borderStrong rounded-xl">
            <p className="text-sm font-medium text-textPrimary">
              No flashcards detected on this page yet
            </p>
            <p className="text-xs text-textSecondary max-w-sm mx-auto">
              Add Toggle blocks (<code className="font-mono">/toggle</code>),{' '}
              <code className="font-mono">H2</code> sections with notes underneath,
              or <code className="font-mono">Q:</code> /{' '}
              <code className="font-mono">A:</code> pairs to generate a deck instantly.
            </p>
          </div>
        ) : (
          <>
            {/* Progress Bar */}
            <div className="h-1.5 rounded-full bg-hover overflow-hidden">
              <div
                style={{ width: `${masteredPct}%` }}
                className="h-full bg-accent transition-all duration-200"
              />
            </div>

            {/* 3D Flip Card */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => setFlipped((f) => !f)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') setFlipped((f) => !f);
              }}
              data-flashcard-flipped={flipped ? 'true' : 'false'}
              className="nf-flashcard-scene h-64 w-full cursor-pointer focus:outline-none"
            >
              <div
                className={`nf-flashcard-inner ${flipped ? 'is-flipped' : ''}`}
              >
                {/* Front */}
                <div className="nf-flashcard-face rounded-xl border border-borderSubtle bg-canvas p-6 flex flex-col justify-between shadow-sm">
                  <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-wider text-textMuted">
                    <span>Question ({current?.source})</span>
                    <span>Click or Space to flip</span>
                  </div>
                  <div className="text-center text-lg font-semibold text-textPrimary leading-snug overflow-y-auto my-auto max-h-40 whitespace-pre-wrap">
                    {current?.front}
                  </div>
                  <div className="h-3" />
                </div>

                {/* Back */}
                <div className="nf-flashcard-face nf-flashcard-back rounded-xl border border-accent/40 bg-elevated p-6 flex flex-col justify-between shadow-sm">
                  <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-wider text-accent">
                    <span>Answer</span>
                    <span className="inline-flex items-center gap-1">
                      <RotateCw className="w-3 h-3" />
                      Flip back
                    </span>
                  </div>
                  <div className="text-center text-sm text-textPrimary leading-relaxed overflow-y-auto my-auto max-h-40 whitespace-pre-wrap">
                    {current?.back}
                  </div>
                  <div className="h-3" />
                </div>
              </div>
            </div>

            {/* Navigation & Mastery Controls */}
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                aria-label="Previous card"
                onClick={() => {
                  setFlipped(false);
                  setIndex((i) => (i - 1 + deck.length) % deck.length);
                }}
                className="p-2 rounded-lg border border-borderSubtle hover:bg-hover text-textSecondary hover:text-textPrimary transition"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAgain}
                  style={{
                    backgroundColor: 'var(--notion-highlight-red)',
                    color: 'var(--notion-text-red)',
                  }}
                  className="px-4 py-1.5 rounded-lg text-xs font-medium hover:opacity-85 transition"
                >
                  Again
                </button>
                <button
                  type="button"
                  onClick={handleGotIt}
                  style={{
                    backgroundColor: 'var(--notion-highlight-green)',
                    color: 'var(--notion-text-green)',
                  }}
                  className="px-4 py-1.5 rounded-lg text-xs font-medium hover:opacity-85 transition"
                >
                  Got it
                </button>
              </div>

              <button
                type="button"
                aria-label="Next card"
                onClick={() => {
                  setFlipped(false);
                  setIndex((i) => (i + 1) % deck.length);
                }}
                className="p-2 rounded-lg border border-borderSubtle hover:bg-hover text-textSecondary hover:text-textPrimary transition"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
