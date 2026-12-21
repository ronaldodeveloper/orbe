import { z } from 'zod';

export const aiSuggestParamSchema = z.object({
  conversationId: z.string().uuid('Identificador de conversa inválido.'),
});
