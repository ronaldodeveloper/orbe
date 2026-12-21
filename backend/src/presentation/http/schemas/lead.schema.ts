import { z } from 'zod';

export const pipelineQuerySchema = z.object({
  brandId: z.string().uuid('Selecione uma marca válida.'),
});

export const leadIdParamSchema = z.object({ id: z.string().uuid('Identificador de lead inválido.') });

export const updateLeadBodySchema = z
  .object({
    stageId: z.string().uuid().optional(),
    assignedUserId: z.string().uuid().nullable().optional(),
    estimatedValue: z.number().finite().min(0).max(999_999_999_999).optional(),
    status: z.enum(['OPEN', 'WON', 'LOST']).optional(),
    lossReason: z.string().trim().max(500, 'O motivo de perda deve ter até 500 caracteres.').nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'Informe ao menos um campo para atualizar o lead.' });

export const createLeadBodySchema = z.object({
  brandId: z.string().uuid('Selecione uma marca válida.'),
  name: z.string().trim().min(2, 'Informe o nome do contato.').max(120),
  phone: z.string().trim().min(10, 'Informe um WhatsApp com DDD.').max(30),
  email: z.string().trim().email('Informe um e-mail válido.').nullable().optional(),
  document: z.string().trim().max(30).nullable().optional(),
  estimatedValue: z.number().finite().min(0).max(999_999_999_999).optional(),
  stageId: z.string().uuid().optional(),
  assignedUserId: z.string().uuid().nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
});

export const contactsQuerySchema = z.object({
  brandId: z.string().uuid().optional(),
  search: z.string().trim().max(120).optional(),
});

export const contactIdParamSchema = z.object({ id: z.string().uuid('Identificador de contato inválido.') });

export const updateContactBodySchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    email: z.string().trim().email('E-mail inválido.').nullable().optional(),
    document: z.string().trim().max(30).nullable().optional(),
    customData: z.record(z.string(), z.unknown()).optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'Informe ao menos um campo para atualizar o contato.' });
