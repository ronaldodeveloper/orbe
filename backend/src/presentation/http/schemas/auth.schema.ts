import { z } from 'zod';

export const loginBodySchema = z.object({
  email: z.string().trim().email('Informe um e-mail válido.'),
  password: z.string().min(6, 'A senha precisa de ao menos 6 caracteres.').max(200),
});

export type LoginBody = z.infer<typeof loginBodySchema>;
