import { z } from 'zod';

const hexColor = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Use uma cor hexadecimal no formato #RRGGBB.');

const customFieldSchema = z.object({
  key: z
    .string()
    .trim()
    .min(1)
    .max(48)
    .regex(/^[a-z0-9_]+$/, 'A chave do campo deve usar apenas letras minúsculas, números e _'),
  label: z.string().trim().min(1).max(80),
  type: z.enum(['text', 'textarea', 'select', 'date', 'number']),
  options: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
  placeholder: z.string().trim().max(120).optional(),
  required: z.boolean().optional(),
});

export const brandIdParamSchema = z.object({ id: z.string().uuid('Identificador de marca inválido.') });

export const createBrandBodySchema = z.object({
  name: z.string().trim().min(2, 'O nome da marca precisa de ao menos 2 caracteres.').max(80),
  slug: z
    .string()
    .trim()
    .max(48)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'O slug deve conter apenas letras minúsculas, números e hífens.')
    .optional(),
  primary: hexColor,
  secondary: hexColor.optional(),
  customFields: z.array(customFieldSchema).max(40).optional(),
  aiConfig: z
    .object({
      mode: z.enum(['AUTO', 'COPILOT', 'OFF']).optional(),
      systemPrompt: z.string().max(6000).optional(),
      knowledgeBase: z.string().max(12000).optional(),
      handoffRules: z.string().max(4000).optional(),
      tone: z.string().max(40).optional(),
    })
    .optional(),
});

export const updateBrandBodySchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    slug: z
      .string()
      .trim()
      .max(48)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug inválido.')
      .optional(),
    primary: hexColor.optional(),
    secondary: hexColor.optional(),
    isActive: z.boolean().optional(),
    logoUrl: z.string().trim().max(500).nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'Informe ao menos um campo para atualizar.' });

export const aiConfigBodySchema = z.object({
  mode: z.enum(['AUTO', 'COPILOT', 'OFF']),
  systemPrompt: z.string().max(6000).default(''),
  knowledgeBase: z.string().max(12000).default(''),
  handoffRules: z.string().max(4000).default(''),
  tone: z.string().trim().min(1).max(40).default('Consultivo'),
});
