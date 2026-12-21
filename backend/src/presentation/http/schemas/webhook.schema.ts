import { z } from 'zod';

const mediaSchema = z
  .object({
    id: z.string().optional(),
    link: z.string().optional(),
    caption: z.string().optional(),
    filename: z.string().optional(),
    mime_type: z.string().optional(),
  })
  .passthrough();

export const metaMessageSchema = z
  .object({
    from: z.string(),
    id: z.string(),
    timestamp: z.string().optional(),
    type: z.string(),
    text: z.object({ body: z.string() }).optional(),
    image: mediaSchema.optional(),
    audio: mediaSchema.optional(),
    video: mediaSchema.optional(),
    document: mediaSchema.optional(),
    button: z.object({ text: z.string() }).optional(),
    interactive: z
      .object({
        button_reply: z.object({ title: z.string() }).optional(),
        list_reply: z.object({ title: z.string() }).optional(),
      })
      .optional(),
  })
  .passthrough();

export const metaWebhookSchema = z
  .object({
    object: z.string().optional(),
    entry: z
      .array(
        z
          .object({
            changes: z.array(
              z
                .object({
                  field: z.string().optional(),
                  value: z
                    .object({
                      metadata: z.object({ phone_number_id: z.string() }).passthrough(),
                      contacts: z
                        .array(z.object({ wa_id: z.string(), profile: z.object({ name: z.string().optional() }).optional() }))
                        .optional(),
                      messages: z.array(metaMessageSchema).optional(),
                    })
                    .passthrough(),
                })
                .passthrough(),
            ),
          })
          .passthrough(),
      )
      .optional(),
  })
  .passthrough();

export const genericWebhookBodySchema = z.object({
  messageId: z.string().trim().min(1).max(200),
  from: z.string().trim().min(8).max(30),
  name: z.string().trim().min(1).max(120).optional(),
  text: z.string().max(4096).optional(),
  type: z.enum(['TEXT', 'IMAGE', 'AUDIO', 'VIDEO', 'DOCUMENT']).optional(),
  mediaUrl: z.string().trim().max(2000).optional(),
  timestamp: z.coerce.date().optional(),
});

export const webhookChannelParamSchema = z.object({
  channelId: z.string().uuid('Identificador de canal inválido.'),
});
