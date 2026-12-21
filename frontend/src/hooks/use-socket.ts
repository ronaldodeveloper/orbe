'use client';

import { createContext, useContext, useEffect, useRef } from 'react';
import type { Socket } from 'socket.io-client';
import type { Channel, ConversationSummary, Lead, Message } from '@/types';

export interface SocketContextValue {
  socket: Socket | null;
  connected: boolean;
}

export const SocketContext = createContext<SocketContextValue>({ socket: null, connected: false });

export function useSocket(): SocketContextValue {
  return useContext(SocketContext);
}

export interface ServerToClientEvents {
  'message:new': { brandId: string; conversationId: string; message: Message };
  'conversation:updated': { brandId: string; conversationId: string; conversation?: ConversationSummary | null };
  'lead:updated': { brandId: string; lead: Lead };
  'channel:updated': { brandId: string; channel: Channel };
}

/** Assina um evento do Socket.IO com o handler sempre atualizado (sem reconectar a cada render). */
export function useSocketEvent<K extends keyof ServerToClientEvents>(
  event: K,
  handler: (payload: ServerToClientEvents[K]) => void,
): void {
  const { socket } = useSocket();
  const handlerRef = useRef(handler);

  useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  useEffect(() => {
    if (!socket) return undefined;
    const listener = (payload: ServerToClientEvents[K]) => handlerRef.current(payload);
    socket.on(event, listener as never);
    return () => {
      socket.off(event, listener as never);
    };
  }, [socket, event]);
}
