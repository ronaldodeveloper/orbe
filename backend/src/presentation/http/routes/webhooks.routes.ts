import { Router } from 'express';
import type { AppContainer } from '../../container';
import { validate } from '../middlewares/validate.middleware';
import {
  genericWebhookBodySchema,
  metaWebhookSchema,
  webhookChannelParamSchema,
} from '../schemas/webhook.schema';

export function createWebhookRoutes(container: AppContainer): Router {
  const router = Router();

  // Meta WhatsApp Cloud API: handshake GET + eventos POST assinados (X-Hub-Signature-256).
  router.get('/whatsapp', container.webhookController.verifyMeta);
  router.post(
    '/whatsapp',
    validate({ body: metaWebhookSchema }),
    container.webhookController.receiveMeta,
  );

  // Gateways baseados em instância: segredo compartilhado por canal.
  router.post(
    '/whatsapp/:channelId',
    validate({ params: webhookChannelParamSchema, body: genericWebhookBodySchema }),
    container.webhookController.receiveGeneric,
  );

  return router;
}
