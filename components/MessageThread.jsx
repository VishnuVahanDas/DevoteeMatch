'use client';

import { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import MessageBubble from '@/components/MessageBubble';

export default function MessageThread({ initialMessages, connectionId, currentUserId }) {
  const [messages, setMessages] = useState(initialMessages);
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  // Only scroll when a message is added — not when one is edited, deleted or marked seen.
  useEffect(() => {
    scrollToBottom();
  }, [messages.length]);

  // Edits/deletes arrive both from our own action result and from the socket broadcast;
  // merging by id makes either order safe. Keep the newest seenAt we know about.
  const applyUpdate = (updated) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === updated.id ? { ...m, ...updated, seenAt: updated.seenAt || m.seenAt } : m))
    );
  };

  const connectionIdRef = useRef(connectionId);
  const currentUserIdRef = useRef(currentUserId);

  useEffect(() => {
    currentUserIdRef.current = currentUserId;
  }, [currentUserId]);

  useEffect(() => {
    connectionIdRef.current = connectionId;
  }, [connectionId]);

  useEffect(() => {
    if (!connectionId) return;

    // Connect to our socket endpoint with reconnection
    const socketInstance = io(window.location.origin, {
      path: '/api/socket/io',
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    // Join room ONLY after connect (auth complete on server); re-join on reconnect
    const joinRoom = () => {
      if (connectionIdRef.current) {
        socketInstance.emit('join-room', connectionIdRef.current);
      }
    };

    // Tell the server we've seen the thread — only while the tab is actually visible,
    // so a background tab doesn't flip the other person's ticks to "seen".
    const markSeen = () => {
      if (connectionIdRef.current && document.visibilityState === 'visible') {
        socketInstance.emit('mark-seen', connectionIdRef.current);
      }
    };

    socketInstance.on('new-message', (newMessage) => {
      setMessages((prev) => {
        // Avoid duplicates
        if (prev.some((m) => m.id === newMessage.id)) return prev;
        return [...prev, newMessage];
      });
      if (newMessage.senderId !== currentUserIdRef.current) markSeen();
    });

    socketInstance.on('message-updated', (updated) => {
      if (updated?.connectionId !== connectionIdRef.current) return;
      applyUpdate(updated);
    });

    // Catches anything that arrived between the page render and the socket joining.
    socketInstance.on('room-joined', markSeen);

    socketInstance.on('messages-seen', ({ connectionId: seenConnId, readerId, seenAt }) => {
      if (seenConnId !== connectionIdRef.current) return;
      setMessages((prev) =>
        prev.map((m) => (m.senderId !== readerId && !m.seenAt ? { ...m, seenAt } : m))
      );
    });

    const onVisibilityChange = () => markSeen();
    document.addEventListener('visibilitychange', onVisibilityChange);

    // The server authenticates asynchronously after the transport connects, so wait
    // for its explicit "authenticated" signal before joining — emitting "join-room"
    // straight off "connect" can race ahead of the server registering its listener.
    socketInstance.on('authenticated', () => {
      console.log('Socket authenticated, joining room');
      joinRoom();
    });

    socketInstance.on('disconnect', (reason) => {
      console.log('Socket disconnected:', reason);
      // Will auto-reconnect if possible due to config
    });

    socketInstance.on('connect_error', (error) => {
      console.error('Socket connection error:', error.message);
      // You can surface this to UI via state if desired
    });

    socketInstance.on('auth-error', (msg) => {
      console.error('Socket auth error:', msg);
      // Disconnect on auth issues
      socketInstance.disconnect();
    });

    // Store socket in ref for stable access
    const socketRef = { current: socketInstance };

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      const currentConnId = connectionIdRef.current;
      if (currentConnId) {
        socketRef.current.emit('leave-room', currentConnId);
      }
      socketRef.current.disconnect();
      socketRef.current.off('new-message');
      socketRef.current.off('room-joined');
      socketRef.current.off('messages-seen');
      socketRef.current.off('message-updated');
      socketRef.current.off('connect');
      socketRef.current.off('disconnect');
      socketRef.current.off('connect_error');
      socketRef.current.off('auth-error');
    };
  }, [connectionId]);

  // Also update if parent re-renders with new initial (fallback)
  useEffect(() => {
    setMessages(initialMessages);
  }, [initialMessages]);

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#FDF8F0]">
      {messages.length > 0 ? (
        messages.map((msg) => (
          <MessageBubble
            key={msg.id}
            msg={msg}
            isMine={msg.senderId === currentUserId}
            onUpdated={applyUpdate}
          />
        ))
      ) : (
        <div className="text-center text-[#6B5B4F] mt-10">
          No messages yet. Start the conversation with respect and sincerity.
        </div>
      )}
      <div ref={messagesEndRef} />
    </div>
  );
}
