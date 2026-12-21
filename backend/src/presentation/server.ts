import http from 'node:http';
import { env } from '../config/env';
import { logger } from '../infrastructure/logging/logger';
import { closePool, query } from '../infrastructure/database/postgres.pool';
import { DelegatingRealtimeGateway } from '../infrastructure/realtime/delegating-realtime.gateway';
import { createSocketServer } from '../infrastructure/realtime/socket.server';
import { buildContainer } from './container';
import { createApp } from './http/app';

async function bootstrap(): Promise<void> {
  // Verifica a conexão com o PostgreSQL antes de abrir a porta.
  await query('SELECT 1');

  const realtime = new DelegatingRealtimeGateway();
  const container = buildContainer(realtime);
  const app = createApp(container);
  const httpServer = http.createServer(app);

  const { io, realtime: socketRealtime } = createSocketServer(httpServer, {
    tokenService: container.tokenService,
    authRepository: container.authRepository,
    brandRepository: container.brandRepository,
  });
  realtime.setDelegate(socketRealtime);

  httpServer.listen(env.PORT, () => {
    logger.info('Orbe CRM API online', {
      env: env.NODE_ENV,
      http: `http://localhost:${env.PORT}`,
      websocket: `ws://localhost:${env.PORT}`,
      health: `http://localhost:${env.PORT}/api/health`,
    });
  });

  const shutdown = (signal: string) => {
    logger.info('Encerrando servidor...', { signal });
    io.close();
    httpServer.close(() => {
      closePool()
        .then(() => process.exit(0))
        .catch(() => process.exit(1));
    });
    setTimeout(() => process.exit(1), 8000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch(async (error) => {
  logger.error('Falha fatal no bootstrap da API', { error });
  await closePool().catch(() => undefined);
  process.exit(1);
});
