import { Router } from 'express';
import type { AppContainer } from '../../container';
import { validate } from '../middlewares/validate.middleware';
import { requireRoles } from '../middlewares/rbac.middleware';
import { auditQuerySchema, cepParamSchema, reportQuerySchema } from '../schemas/integrations.schema';
import { aiSuggestParamSchema } from '../schemas/ai.schema';
import { uploadSingleFile } from '../middlewares/upload.middleware';

export function createReportRoutes(container: AppContainer): Router {
  const router = Router();
  router.get('/reports/summary', validate({ query: reportQuerySchema }), container.reportController.summary);
  router.get(
    '/audit-logs',
    requireRoles('SUPER_ADMIN', 'MANAGER'),
    validate({ query: auditQuerySchema }),
    container.reportController.audit,
  );
  return router;
}

export function createIntegrationRoutes(container: AppContainer): Router {
  const router = Router();
  router.get(
    '/integrations/cep/:cep',
    validate({ params: cepParamSchema }),
    container.integrationController.lookupCep,
  );
  return router;
}

export function createPortalRoutes(container: AppContainer): Router {
  const router = Router();
  router.get('/portal/overview', container.portalController.overview);
  return router;
}

export function createAiRoutes(container: AppContainer): Router {
  const router = Router();
  router.post(
    '/ai/suggest/:conversationId',
    validate({ params: aiSuggestParamSchema }),
    container.aiController.suggest,
  );
  return router;
}

export function createUploadRoutes(container: AppContainer): Router {
  const router = Router();
  router.post('/uploads', uploadSingleFile, container.uploadController.create);
  return router;
}
