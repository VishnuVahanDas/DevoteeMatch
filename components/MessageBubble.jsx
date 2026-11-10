'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { editMessage, deleteMessage } from '@/lib/actions';
import { canEditMessage } from '@/lib/message-format';
import SeenTicks from '@/components/SeenTicks';

function formatTime(date) {
  return new Date(date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function MessageBubble({ msg, isMine, onUpdated }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(msg.content);
  const [isPending, startTransition] = useTransition();
  const menuRef = useRef(null);

  const isDeleted = Boolean(msg.deletedAt);
  // Evaluated when the menu opens, so an old message doesn't offer "Edit" just because
  // the page was loaded inside the 15-minute window.
  const [editable, setEditable] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    const onKey = (e) => e.key === 'Escape' && setMenuOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('touchstart', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('touchstart', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const openMenu = () => {
    setEditable(canEditMessage(msg));
    setMenuOpen((v) => !v);
  };

  const startEdit = () => {
    setMenuOpen(false);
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
    setMenuOpen(false);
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

  const bubbleClass = isMine
    ? 'bg-[#9B2335] text-white'
    : 'bg-white border border-[#E8DFD0]';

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

  return (
    <div className={`group flex items-start gap-1 ${isMine ? 'justify-end' : 'justify-start'}`}>
      {isMine && !editing && (
        <div className="relative self-center" ref={menuRef}>
          <button
            type="button"
            onClick={openMenu}
            disabled={isPending}
            aria-label="Message options"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            data-testid="message-options"
            className="rounded-full px-2 py-1 text-lg leading-none text-[#6B5B4F] hover:bg-[#E8DFD0] md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 transition-opacity"
          >
            ⋯
          </button>
          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-full z-10 mt-1 w-28 overflow-hidden rounded-xl border border-[#E8DFD0] bg-white text-sm text-[#2B1D14] shadow-lg"
            >
              {editable && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={startEdit}
                  data-testid="message-edit"
                  className="block w-full px-3 py-2 text-left hover:bg-[#FDF8F0]"
                >
                  Edit
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={handleDelete}
                data-testid="message-delete"
                className="block w-full px-3 py-2 text-left text-[#9B2335] hover:bg-[#FFF7F5]"
              >
                Delete
              </button>
            </div>
          )}
        </div>
      )}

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
          <div className="whitespace-pre-wrap break-words">{msg.content}</div>
        )}

        {!editing && (
          <div className="mt-1 flex items-center justify-end gap-1 text-[10px]">
            {msg.editedAt && <span className="opacity-60 italic">edited</span>}
            <span className="opacity-60">{formatTime(msg.createdAt)}</span>
            {isMine && (
              <SeenTicks seen={Boolean(msg.seenAt)} className={msg.seenAt ? 'text-sky-300' : 'text-white/60'} />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
