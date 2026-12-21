import { z } from 'zod';

export const teamUserIdParamSchema = z.object({
  id: z.string().uuid('Identificador de usuário inválido.'),
});

const nameSchema = z
  .string()
  .trim()
  .min(2, 'O nome precisa de ao menos 2 caracteres.')
  .max(80, 'O nome pode ter no máximo 80 caracteres.');

const emailSchema = z.string().trim().email('Informe um e-mail válido.').max(160);

const passwordSchema = z
  .string()
  .min(8, 'A senha precisa de ao menos 8 caracteres.')
  .max(200, 'A senha é muito longa.');

const roleSchema = z.enum(['SUPER_ADMIN', 'MANAGER', 'SDR', 'AGENT', 'PARTNER']);
const brandIdsSchema = z.array(z.string().uuid('Identificador de marca inválido.')).max(100);

export const createTeamUserBodySchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
  role: roleSchema,
  brandIds: brandIdsSchema.optional(),
  isActive: z.boolean().optional(),
});

export const updateTeamUserBodySchema = z
  .object({
    name: nameSchema.optional(),
    email: emailSchema.optional(),
    password: passwordSchema.optional(),
    role: roleSchema.optional(),
    brandIds: brandIdsSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Informe ao menos um campo para atualizar.',
  });
