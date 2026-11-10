'use client';

import { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import SeenTicks from '@/components/SeenTicks';

export default function MessageThread({ initialMessages, connectionId, currentUserId }) {
  const [messages, setMessages] = useState(initialMessages);
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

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
        messages.map((msg) => {
          const isMine = msg.senderId === currentUserId;
          return (
            <div key={msg.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[70%] rounded-2xl px-4 py-2 text-sm ${isMine ? 'bg-[#9B2335] text-white' : 'bg-white border border-[#E8DFD0]'}`}>
                <div>{msg.content}</div>
                <div className="mt-1 flex items-center justify-end gap-1 text-[10px]">
                  <span className="opacity-60">
                    {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                  {isMine && (
                    <SeenTicks seen={Boolean(msg.seenAt)} className={msg.seenAt ? 'text-sky-300' : 'text-white/60'} />
                  )}
                </div>
              </div>
            </div>
          );
        })
      ) : (
        <div className="text-center text-[#6B5B4F] mt-10">
          No messages yet. Start the conversation with respect and sincerity.
        </div>
      )}
      <div ref={messagesEndRef} />
    </div>
  );
}
