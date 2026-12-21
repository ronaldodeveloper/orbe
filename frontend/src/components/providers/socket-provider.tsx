'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { io, type Socket } from 'socket.io-client';
import { useAuth } from '@/hooks/use-auth';
import { SocketContext } from '@/hooks/use-socket';
import { API_ORIGIN, getAccessToken, refreshAccessToken } from '@/services/api';

/**
 * Conexão Socket.IO autenticada (salas por brand_id e user_id no servidor).
 * Parceiros não abrem WebSocket: o portal é somente leitura sob demanda.
 */
export function SocketProvider({ children }: { children: ReactNode }) {
  const { status, user } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);

  const userId = user?.id ?? null;
  const role = user?.role ?? null;

  useEffect(() => {
    if (status !== 'authenticated' || !userId || role === 'PARTNER') {
      setSocket(null);
      setConnected(false);
      return undefined;
    }
    const token = getAccessToken();
    if (!token) return undefined;

    const instance = io(API_ORIGIN, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1200,
      reconnectionDelayMax: 8000,
      withCredentials: true,
    });

    setSocket(instance);

    instance.on('connect', () => setConnected(true));
    instance.on('disconnect', () => setConnected(false));
    instance.on('connect_error', (error: Error) => {
      setConnected(false);
      // O access token é curto: se o handshake falhar por expiração, renova e reconecta.
      if (error?.message === 'UNAUTHORIZED') {
        void refreshAccessToken().then((renewed) => {
          if (!renewed) return;
          instance.auth = { token: renewed };
          instance.connect();
        });
      }
    });

    return () => {
      instance.removeAllListeners();
      instance.disconnect();
      setSocket(null);
      setConnected(false);
    };
  }, [status, userId, role]);

  const value = useMemo(() => ({ socket, connected }), [socket, connected]);

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}
