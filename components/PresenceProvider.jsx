'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';

// Map of userId -> { online: boolean, lastSeen: string|null } for this user's matches.
// Only filled for people the server says we're allowed to see (accepted, not blocked).
const PresenceContext = createContext(null);

export function usePresence(userId) {
  const presence = useContext(PresenceContext);
  if (!presence || !userId) return null;
  return presence[userId] || null;
}

export default function PresenceProvider({ enabled, children }) {
  const [presence, setPresence] = useState({});

  useEffect(() => {
    if (!enabled) return;

    const socket = io(window.location.origin, {
      path: '/api/socket/io',
      withCredentials: true,
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
    });

    // Fires after server-side auth, including after every reconnect, so the
    // snapshot always replaces whatever we had while disconnected.
    socket.on('authenticated', () => socket.emit('presence-sync'));

    socket.on('presence-snapshot', (onlineIds) => {
      if (!Array.isArray(onlineIds)) return;
      setPresence((prev) => {
        const next = {};
        for (const [id, value] of Object.entries(prev)) next[id] = { ...value, online: false };
        for (const id of onlineIds) next[id] = { online: true, lastSeen: null };
        return next;
      });
    });

    socket.on('presence', ({ userId, online, lastSeen }) => {
      if (!userId) return;
      setPresence((prev) => ({ ...prev, [userId]: { online: Boolean(online), lastSeen: lastSeen || null } }));
    });

    socket.on('auth-error', () => socket.disconnect());

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [enabled]);

  return <PresenceContext.Provider value={presence}>{children}</PresenceContext.Provider>;
}
