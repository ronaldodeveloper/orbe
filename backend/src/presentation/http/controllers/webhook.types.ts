import type { z } from 'zod';
import type { metaMessageSchema, metaWebhookSchema } from '../schemas/webhook.schema';

export type MetaWebhookPayload = z.infer<typeof metaWebhookSchema>;
export type MetaMessagePayload = z.infer<typeof metaMessageSchema>;
