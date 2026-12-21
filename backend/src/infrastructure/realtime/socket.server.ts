import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { corsOrigins } from '../../config/env';
import type { AuthRepository } from '../../domain/repositories/auth.repository';
import type { BrandRepository } from '../../domain/repositories/brand.repository';
import type { TokenService } from '../../domain/gateways/token.service';
import type { RealtimeGateway } from '../../domain/gateways/realtime.gateway';
import type { ChannelPublic } from '../../domain/entities/channel';
import type { ConversationSummary, Lead, Message } from '../../domain/entities/crm';
import { logger } from '../logging/logger';

interface SocketData {
  userId: string;
  role: string;
  brandIds: string[];
}

export class SocketRealtimeGateway implements RealtimeGateway {
  constructor(private readonly io: SocketIOServer) {}

  emitMessageNew(input: { brandId: string; conversationId: string; message: Message }): void {
    this.io.to(`brand:${input.brandId}`).emit('message:new', input);
  }

  emitConversationUpdated(input: {
    brandId: string;
    conversationId: string;
    conversation?: ConversationSummary | null;
  }): void {
    this.io.to(`brand:${input.brandId}`).emit('conversation:updated', input);
  }

  emitLeadUpdated(input: { brandId: string; lead: Lead }): void {
    this.io.to(`brand:${input.brandId}`).emit('lead:updated', input);
  }

  emitChannelUpdated(input: { brandId: string; channel: ChannelPublic }): void {
    this.io.to(`brand:${input.brandId}`).emit('channel:updated', input);
  }
}

export function createSocketServer(
  httpServer: HttpServer,
  deps: {
    tokenService: TokenService;
    authRepository: AuthRepository;
    brandRepository: BrandRepository;
  },
): { io: SocketIOServer; realtime: SocketRealtimeGateway } {
  const io = new SocketIOServer(httpServer, {
    cors: { origin: corsOrigins, credentials: true },
    transports: ['websocket', 'polling'],
    pingInterval: 25_000,
    pingTimeout: 20_000,
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token as string | undefined;
      if (!token) return next(new Error('UNAUTHORIZED'));

      const payload = deps.tokenService.verifyAccess(token);
      const user = await deps.authRepository.findUserById(payload.sub);
      if (!user || !user.isActive) return next(new Error('UNAUTHORIZED'));

      const brands = await deps.brandRepository.listForUser(user.id, user.role);
      const brandIds = brands.map((brand) => brand.id);

      const data: SocketData = { userId: user.id, role: user.role, brandIds };
      socket.data = data;
      return next();
    } catch {
      return next(new Error('UNAUTHORIZED'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const data = socket.data as SocketData;
    socket.join(`user:${data.userId}`);
    for (const brandId of data.brandIds) {
      socket.join(`brand:${brandId}`);
    }
    logger.debug('Socket conectado', { userId: data.userId, rooms: data.brandIds.length });

    socket.on('disconnect', (reason) => {
      logger.debug('Socket desconectado', { userId: data.userId, reason });
    });
  });

  return { io, realtime: new SocketRealtimeGateway(io) };
}
