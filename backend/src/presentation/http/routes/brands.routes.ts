import { Router } from 'express';
import { z } from 'zod';
import type { AppContainer } from '../../container';
import { requireRoles } from '../middlewares/rbac.middleware';
import { validate } from '../middlewares/validate.middleware';
import {
  aiConfigBodySchema,
  brandIdParamSchema,
  createBrandBodySchema,
  updateBrandBodySchema,
} from '../schemas/brand.schema';

export function createBrandRoutes(container: AppContainer): Router {
  const router = Router();

  router.get('/', container.brandController.list);
  router.post(
    '/',
    requireRoles('SUPER_ADMIN'),
    validate({ body: createBrandBodySchema }),
    container.brandController.create,
  );
  router.patch(
    '/:id',
    requireRoles('SUPER_ADMIN'),
    validate({ params: brandIdParamSchema, body: updateBrandBodySchema }),
    container.brandController.update,
  );
  router.put(
    '/:id/ai-config',
    requireRoles('SUPER_ADMIN', 'MANAGER'),
    validate({ params: brandIdParamSchema, body: aiConfigBodySchema }),
    container.brandController.updateAiConfig,
  );

  return router;
}

const channelsQuerySchema = z.object({ brandId: z.string().uuid().optional() });
const channelStatusParamSchema = z.object({ id: z.string().uuid('Identificador de canal inválido.') });
const channelStatusBodySchema = z.object({
  status: z.enum(['CONNECTED', 'DISCONNECTED', 'CONNECTING', 'ERROR']),
});

export function createChannelRoutes(container: AppContainer): Router {
  const router = Router();
  router.get('/', validate({ query: channelsQuerySchema }), container.channelController.list);
  router.patch(
    '/:id/status',
    requireRoles('SUPER_ADMIN'),
    validate({ params: channelStatusParamSchema, body: channelStatusBodySchema }),
    container.channelController.updateStatus,
  );
  return router;
}
