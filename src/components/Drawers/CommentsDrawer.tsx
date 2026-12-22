import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CornerDownRight,
  MessageSquare,
  Pencil,
  RotateCcw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type { PageComment } from '../../../shared/types';

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(16).slice(2, 6)}`;
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const CommentsDrawer: React.FC<{
  open: boolean;
  comments: PageComment[];
  onChangeComments: (next: PageComment[]) => void;
  onClose: () => void;
}> = ({ open, comments, onChangeComments, onClose }) => {
  const [draft, setDraft] = useState('');
  const [filter, setFilter] = useState<'open' | 'resolved'>('open');
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const openCount = comments.filter((c) => !c.resolved).length;
  const resolvedCount = comments.filter((c) => c.resolved).length;
  const visible = comments.filter((c) =>
    filter === 'resolved' ? c.resolved : !c.resolved
  );

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    const next: PageComment = {
      id: makeId('cmt'),
      text: clean,
      createdAt: new Date().toISOString(),
      resolved: false,
      replies: [],
    };
    onChangeComments([next, ...comments]);
    setDraft('');
    setFilter('open');
  };

  const handleAddReply = (commentId: string) => {
    const clean = replyDraft.trim();
    if (!clean) return;
    onChangeComments(
      comments.map((c) =>
        c.id === commentId
          ? {
              ...c,
              replies: [
                ...c.replies,
                { id: makeId('rep'), text: clean, createdAt: new Date().toISOString() },
              ],
            }
          : c
      )
    );
    setReplyDraft('');
    setReplyingToId(null);
  };

  const handleSaveEdit = (commentId: string) => {
    const clean = editDraft.trim();
    if (!clean) return;
    onChangeComments(
      comments.map((c) =>
        c.id === commentId
          ? { ...c, text: clean, updatedAt: new Date().toISOString() }
          : c
      )
    );
    setEditingId(null);
    setEditDraft('');
  };

  const handleToggleResolve = (commentId: string) => {
    onChangeComments(
      comments.map((c) =>
        c.id === commentId ? { ...c, resolved: !c.resolved } : c
      )
    );
  };

  const handleDelete = (commentId: string) => {
    onChangeComments(comments.filter((c) => c.id !== commentId));
  };

  return (
    <aside className="no-print nf-drawer-in w-80 shrink-0 h-screen border-l border-borderSubtle bg-sidebar flex flex-col z-30 select-none">
      {/* Header */}
      <div className="h-11 px-3.5 border-b border-borderSubtle flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 text-xs font-semibold text-textPrimary">
          <MessageSquare className="w-3.5 h-3.5 text-textMuted" />
          <span>Comments</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Close comments"
          className="p-1 rounded hover:bg-hover text-textMuted hover:text-textPrimary transition"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Filter tabs */}
      <div className="px-3 py-2 border-b border-borderSubtle flex items-center gap-1 shrink-0 text-[11px]">
        <button
          type="button"
          onClick={() => setFilter('open')}
          className={`px-2.5 py-1 rounded-md transition ${
            filter === 'open'
              ? 'bg-hover text-textPrimary font-medium'
              : 'text-textSecondary hover:bg-hover/60'
          }`}
        >
          Open ({openCount})
        </button>
        <button
          type="button"
          onClick={() => setFilter('resolved')}
          className={`px-2.5 py-1 rounded-md transition ${
            filter === 'resolved'
              ? 'bg-hover text-textPrimary font-medium'
              : 'text-textSecondary hover:bg-hover/60'
          }`}
        >
          Resolved ({resolvedCount})
        </button>
      </div>

      {/* New comment box */}
      <form
        onSubmit={handleAddComment}
        className="p-3 border-b border-borderSubtle space-y-2 shrink-0"
      >
        <textarea
          rows={2}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              e.preventDefault();
              handleAddComment(e);
            }
          }}
          placeholder="Add a comment..."
          className="w-full rounded-lg bg-canvas border border-borderSubtle px-2.5 py-2 text-xs text-textPrimary placeholder:text-textMuted focus:outline-none focus:border-accent resize-none"
        />
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={!draft.trim()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-accent text-white text-xs font-medium disabled:opacity-40 hover:opacity-90 transition"
          >
            <Send className="w-3 h-3" />
            <span>Comment</span>
          </button>
        </div>
      </form>

      {/* Comment list */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {visible.length === 0 ? (
          <div className="py-10 text-center text-xs text-textMuted">
            {filter === 'open' ? 'No open comments' : 'No resolved comments'}
          </div>
        ) : (
          visible.map((comment) => {
            const isEditing = editingId === comment.id;
            const isReplying = replyingToId === comment.id;
            return (
              <div
                key={comment.id}
                className="rounded-lg border border-borderSubtle bg-canvas/70 p-2.5 space-y-2 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[10px] text-textMuted">
                    {formatTime(comment.createdAt)}
                    {comment.updatedAt ? ' · edited' : ''}
                  </span>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      title={comment.resolved ? 'Reopen comment' : 'Resolve comment'}
                      onClick={() => handleToggleResolve(comment.id)}
                      className="p-1 rounded hover:bg-hover text-textMuted hover:text-[var(--notion-text-green)] transition"
                    >
                      {comment.resolved ? (
                        <RotateCcw className="w-3 h-3" />
                      ) : (
                        <CheckCircle2 className="w-3 h-3" />
                      )}
                    </button>
                    <button
                      type="button"
                      title="Edit comment"
                      onClick={() => {
                        setEditingId(comment.id);
                        setEditDraft(comment.text);
                      }}
                      className="p-1 rounded hover:bg-hover text-textMuted hover:text-textPrimary transition"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      title="Delete comment"
                      onClick={() => handleDelete(comment.id)}
                      className="p-1 rounded hover:bg-hover text-textMuted hover:text-[var(--notion-text-red)] transition"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {isEditing ? (
                  <div className="space-y-1.5">
                    <textarea
                      rows={2}
                      value={editDraft}
                      autoFocus
                      onChange={(e) => setEditDraft(e.target.value)}
                      className="w-full rounded bg-elevated border border-accent px-2 py-1 text-xs text-textPrimary focus:outline-none resize-none"
                    />
                    <div className="flex justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-2 py-0.5 rounded text-[11px] text-textSecondary hover:bg-hover"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(comment.id)}
                        className="px-2 py-0.5 rounded text-[11px] bg-accent text-white"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-textPrimary whitespace-pre-wrap leading-relaxed select-text">
                    {comment.text}
                  </p>
                )}

                {/* Replies */}
                {comment.replies.length > 0 && (
                  <div className="pl-2.5 border-l border-borderSubtle space-y-1.5 pt-1">
                    {comment.replies.map((reply) => (
                      <div key={reply.id} className="space-y-0.5">
                        <div className="text-[10px] text-textMuted">
                          {formatTime(reply.createdAt)}
                        </div>
                        <p className="text-textSecondary whitespace-pre-wrap leading-relaxed select-text">
                          {reply.text}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {isReplying ? (
                  <div className="flex items-center gap-1 pt-1">
                    <input
                      type="text"
                      value={replyDraft}
                      autoFocus
                      onChange={(e) => setReplyDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddReply(comment.id);
                        } else if (e.key === 'Escape') {
                          setReplyingToId(null);
                        }
                      }}
                      placeholder="Write a reply..."
                      className="flex-1 px-2 py-1 rounded bg-elevated border border-borderSubtle text-xs text-textPrimary focus:outline-none focus:border-accent"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddReply(comment.id)}
                      className="px-2 py-1 rounded bg-accent text-white text-[11px]"
                    >
                      Reply
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setReplyingToId(comment.id);
                      setReplyDraft('');
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-textMuted hover:text-textPrimary transition"
                  >
                    <CornerDownRight className="w-3 h-3" />
                    <span>Reply</span>
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
