import { z } from 'zod';

export const cepParamSchema = z.object({
  cep: z.string().trim().min(8, 'Informe um CEP com 8 dígitos.').max(10),
});

export const reportQuerySchema = z.object({
  brandId: z.string().uuid().optional(),
});

export const auditQuerySchema = z.object({
  brandId: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});
