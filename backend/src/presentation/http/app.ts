import { randomUUID } from 'node:crypto';
import express, { Router, type Express, type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { corsOrigins, env } from '../../config/env';
import { query } from '../../infrastructure/database/postgres.pool';
import { UPLOAD_DIR } from '../../infrastructure/uploads/upload.service';
import { logger } from '../../infrastructure/logging/logger';
import type { AppContainer } from '../container';
import { createAuthMiddleware } from './middlewares/auth.middleware';
import { apiRateLimiter } from './middlewares/rate-limit.middleware';
import { errorHandler, notFoundHandler } from './middlewares/error.middleware';
import { createAuthPublicRoutes } from './routes/auth.routes';
import { createBrandRoutes, createChannelRoutes } from './routes/brands.routes';
import { createTeamRoutes } from './routes/team.routes';
import { createConversationRoutes } from './routes/conversations.routes';
import {
  createContactRoutes,
  createLeadRoutes,
  createPipelineRoutes,
  createTaskRoutes,
} from './routes/crm.routes';
import {
  createAiRoutes,
  createIntegrationRoutes,
  createPortalRoutes,
  createReportRoutes,
  createUploadRoutes,
} from './routes/misc.routes';
import { createWebhookRoutes } from './routes/webhooks.routes';

export function createApp(container: AppContainer): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(express.static('public'));

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || corsOrigins.includes(origin)) return callback(null, true);
        return callback(new Error('Origem não permitida pelo CORS.'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Webhook-Secret', 'X-Hub-Signature-256'],
    }),
  );

  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buffer) => {
        (req as Request).rawBody = Buffer.from(buffer);
      },
    }),
  );
  app.use(cookieParser());

  // Request ID + log estruturado de requisições lentas ou com erro.
  app.use((req: Request, res: Response, next: NextFunction) => {
    const requestId = req.headers['x-request-id']?.toString() || randomUUID();
    res.setHeader('X-Request-Id', requestId);
    const startedAt = Date.now();
    res.on('finish', () => {
      const duration = Date.now() - startedAt;
      if (res.statusCode >= 400 || duration > 1500) {
        logger.info('HTTP request', {
          requestId,
          method: req.method,
          path: req.originalUrl,
          status: res.statusCode,
          durationMs: duration,
        });
      }
    });
    next();
  });

  // Arquivos enviados ficam fora de /api e são servidos com nosniff + cache imutável.
  app.use(
    '/uploads',
    express.static(UPLOAD_DIR, {
      fallthrough: true,
      maxAge: '7d',
      index: false,
      dotfiles: 'deny',
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      },
    }),
  );

  const api = Router();
  api.use(apiRateLimiter);
  api.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  api.get('/health', async (_req: Request, res: Response) => {
    try {
      await query('SELECT 1');
      res.status(200).json({
        status: 'ok',
        service: 'orbe-crm-api',
        database: 'connected',
        timestamp: new Date().toISOString(),
        uptimeSeconds: Math.round(process.uptime()),
      });
    } catch {
      res.status(503).json({ status: 'degraded', service: 'orbe-crm-api', database: 'unavailable' });
    }
  });

  // Rotas públicas: webhooks validam assinatura/segredo próprios; auth tem rate limit dedicado.
  api.use('/webhooks', createWebhookRoutes(container));
  api.use('/auth', createAuthPublicRoutes(container));

  // A partir daqui, todas as rotas exigem JWT válido e recalculam o escopo de marcas.
  const requireAuth = createAuthMiddleware({
    authRepository: container.authRepository,
    brandRepository: container.brandRepository,
    tokenService: container.tokenService,
  });
  api.use(requireAuth);

  api.get('/auth/me', container.authController.me);
  api.use('/brands', createBrandRoutes(container));
  api.use('/team', createTeamRoutes(container));
  api.use('/channels', createChannelRoutes(container));
  api.use('/conversations', createConversationRoutes(container));
  api.use('/pipelines', createPipelineRoutes(container));
  api.use('/leads', createLeadRoutes(container));
  api.use('/contacts', createContactRoutes(container));
  api.use('/tasks', createTaskRoutes(container));
  api.use('/', createReportRoutes(container));
  api.use('/', createIntegrationRoutes(container));
  api.use('/', createPortalRoutes(container));
  api.use('/', createAiRoutes(container));
  api.use('/', createUploadRoutes(container));

  api.use(notFoundHandler);

  app.use('/api', api);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export const serverInfo = {
  env: env.NODE_ENV,
  port: env.PORT,
  corsOrigins,
};
