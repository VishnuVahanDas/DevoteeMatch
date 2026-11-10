'use client';

import { useEffect, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { editMessage, deleteMessage } from '@/lib/actions';
import { canEditMessage, MESSAGE_EDIT_WINDOW_MS } from '@/lib/message-format';
import SeenTicks from '@/components/SeenTicks';

function formatTime(date) {
  return new Date(date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// "Edit" is only shown while the 15-minute window is open; this hides it on time
// even if the page is left open. The server enforces the same rule regardless.
function useCanEdit(msg) {
  // Computed once on mount; after that only the timer below flips it off.
  const [withinWindow] = useState(() => canEditMessage(msg));
  const [expired, setExpired] = useState(false);
  const createdAtMs = new Date(msg.createdAt).getTime();

  useEffect(() => {
    if (!withinWindow) return;
    const remaining = createdAtMs + MESSAGE_EDIT_WINDOW_MS - Date.now();
    const timer = setTimeout(() => setExpired(true), Math.max(0, remaining));
    return () => clearTimeout(timer);
  }, [withinWindow, createdAtMs]);

  return withinWindow && !expired && !msg.deletedAt;
}

export default function MessageBubble({ msg, isMine, onUpdated }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(msg.content);
  const [isPending, startTransition] = useTransition();
  const editable = useCanEdit(msg);

  const isDeleted = Boolean(msg.deletedAt);

  const startEdit = () => {
    setDraft(msg.content);
    setEditing(true);
  };

  const saveEdit = (e) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text) {
      toast.error('Message cannot be empty');
      return;
    }
    if (text === msg.content) {
      setEditing(false);
      return;
    }
    startTransition(async () => {
      const result = await editMessage(msg.id, text);
      if (!result.success) {
        toast.error(result.error || 'Failed to edit message');
        return;
      }
      if (result.message) onUpdated(result.message);
      setEditing(false);
    });
  };

  const handleDelete = () => {
    if (!window.confirm('Delete this message for everyone?')) return;
    startTransition(async () => {
      const result = await deleteMessage(msg.id);
      if (!result.success) {
        toast.error(result.error || 'Failed to delete message');
        return;
      }
      if (result.message) onUpdated(result.message);
    });
  };

  if (isDeleted) {
    return (
      <div className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
        <div
          className={`max-w-[85%] md:max-w-[70%] rounded-2xl px-4 py-2 text-sm italic opacity-70 ${isMine ? 'bg-[#9B2335]/70 text-white' : 'bg-white border border-[#E8DFD0] text-[#6B5B4F]'}`}
          data-testid="message-deleted"
        >
          <div>{isMine ? 'You deleted this message' : 'This message was deleted'}</div>
          <div className="mt-1 text-right text-[10px] not-italic opacity-60">{formatTime(msg.createdAt)}</div>
        </div>
      </div>
    );
  }

  const bubbleClass = isMine
    ? 'bg-[#9B2335] text-white'
    : 'bg-white border border-[#E8DFD0]';

  return (
    <div className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[85%] md:max-w-[70%] rounded-2xl px-4 py-2 text-sm ${bubbleClass} ${isPending ? 'opacity-60' : ''}`}>
        {editing ? (
          <form onSubmit={saveEdit} className="flex min-w-[200px] flex-col gap-2">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) saveEdit(e);
                if (e.key === 'Escape') setEditing(false);
              }}
              maxLength={2000}
              rows={2}
              autoFocus
              data-testid="message-edit-input"
              className="w-full resize-none rounded-lg bg-white/95 px-2 py-1 text-sm text-[#2B1D14] outline-none"
            />
            <div className="flex justify-end gap-2 text-xs">
              <button type="button" onClick={() => setEditing(false)} className="rounded-full px-3 py-1 hover:bg-white/15">
                Cancel
              </button>
              <button
                type="submit"
                disabled={isPending || !draft.trim()}
                data-testid="message-edit-save"
                className="rounded-full bg-white px-3 py-1 font-medium text-[#9B2335] disabled:opacity-60"
              >
                {isPending ? 'Saving…' : 'Save'}
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="whitespace-pre-wrap break-words">{msg.content}</div>

            <div className="mt-1 flex items-center justify-end gap-2 text-[10px]">
              {isMine && (
                <span className="mr-auto flex items-center gap-2">
                  {editable && (
                    <button
                      type="button"
                      onClick={startEdit}
                      disabled={isPending}
                      data-testid="message-edit"
                      className="text-white/75 underline-offset-2 hover:text-white hover:underline disabled:opacity-50"
                    >
                      Edit
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={isPending}
                    data-testid="message-delete"
                    className="text-white/75 underline-offset-2 hover:text-white hover:underline disabled:opacity-50"
                  >
                    Delete
                  </button>
                </span>
              )}
              <span className="flex items-center gap-1">
                {msg.editedAt && <span className="opacity-60 italic">edited</span>}
                <span className="opacity-60">{formatTime(msg.createdAt)}</span>
                {isMine && (
                  <SeenTicks seen={Boolean(msg.seenAt)} className={msg.seenAt ? 'text-sky-300' : 'text-white/60'} />
                )}
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
