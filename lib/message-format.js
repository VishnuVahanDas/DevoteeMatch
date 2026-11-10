// Shared by server actions, the messages page and the socket layer (which runs as plain
// Node outside Next's bundler), so this file must not import anything.

export const MESSAGE_EDIT_WINDOW_MS = 15 * 60 * 1000;

export function canEditMessage(message, now = Date.now()) {
  if (!message || message.deletedAt) return false;
  return now - new Date(message.createdAt).getTime() <= MESSAGE_EDIT_WINDOW_MS;
}

// Shape a message for the browser. Deleted messages keep their text in the database for
// moderation, but it must never leave the server.
export function toClientMessage(message) {
  return {
    id: message.id,
    connectionId: message.connectionId,
    senderId: message.senderId,
    content: message.deletedAt ? '' : message.content,
    createdAt: message.createdAt,
    seenAt: message.seenAt ?? null,
    editedAt: message.editedAt ?? null,
    deletedAt: message.deletedAt ?? null,
  };
}
