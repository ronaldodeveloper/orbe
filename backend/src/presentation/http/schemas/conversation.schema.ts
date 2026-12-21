import { z } from 'zod';

export const conversationIdParamSchema = z.object({ id: z.string().uuid('Identificador de conversa inválido.') });

export const listConversationsQuerySchema = z.object({
  brandId: z.string().uuid().optional(),
});

export const sendMessageBodySchema = z.object({
  body: z.string().max(4096, 'A mensagem excede 4.096 caracteres.').optional(),
  isInternalNote: z.boolean().optional(),
  messageType: z.enum(['TEXT', 'IMAGE', 'AUDIO', 'VIDEO', 'DOCUMENT', 'TEMPLATE']).optional(),
  mediaUrl: z.string().trim().max(2000).nullable().optional(),
});

export const updateConversationBodySchema = z
  .object({
    assignedUserId: z.string().uuid().nullable().optional(),
    status: z.enum(['OPEN', 'WAITING', 'CLOSED']).optional(),
    aiMode: z.enum(['AUTO', 'COPILOT', 'OFF']).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'Informe ao menos um campo para atualizar.' });

export const channelStatusBodySchema = z.object({
  status: z.enum(['CONNECTED', 'DISCONNECTED', 'CONNECTING', 'ERROR']),
});

export const channelIdParamSchema = z.object({ id: z.string().uuid('Identificador de canal inválido.') });
