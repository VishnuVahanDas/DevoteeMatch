'use client';

import { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';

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

    socketInstance.on('new-message', (newMessage) => {
      setMessages((prev) => {
        // Avoid duplicates
        if (prev.some((m) => m.id === newMessage.id)) return prev;
        return [...prev, newMessage];
      });
    });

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
      const currentConnId = connectionIdRef.current;
      if (currentConnId) {
        socketRef.current.emit('leave-room', currentConnId);
      }
      socketRef.current.disconnect();
      socketRef.current.off('new-message');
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
                <div className="text-[10px] opacity-60 mt-1 text-right">
                  {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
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
