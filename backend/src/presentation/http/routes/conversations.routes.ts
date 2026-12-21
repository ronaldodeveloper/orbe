import { Router } from 'express';
import type { AppContainer } from '../../container';
import { validate } from '../middlewares/validate.middleware';
import {
  conversationIdParamSchema,
  listConversationsQuerySchema,
  sendMessageBodySchema,
  updateConversationBodySchema,
} from '../schemas/conversation.schema';

export function createConversationRoutes(container: AppContainer): Router {
  const router = Router();

  router.get(
    '/',
    validate({ query: listConversationsQuerySchema }),
    container.conversationController.list,
  );
  router.get(
    '/:id',
    validate({ params: conversationIdParamSchema }),
    container.conversationController.get,
  );
  router.post(
    '/:id/messages',
    validate({ params: conversationIdParamSchema, body: sendMessageBodySchema }),
    container.conversationController.send,
  );
  router.patch(
    '/:id',
    validate({ params: conversationIdParamSchema, body: updateConversationBodySchema }),
    container.conversationController.update,
  );
  router.post(
    '/:id/read',
    validate({ params: conversationIdParamSchema }),
    container.conversationController.markRead,
  );

  return router;
}
