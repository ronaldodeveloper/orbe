import { z } from 'zod';

export const taskIdParamSchema = z.object({ id: z.string().uuid('Identificador de tarefa inválido.') });

export const createTaskBodySchema = z.object({
  brandId: z.string().uuid('Selecione uma marca válida.'),
  leadId: z.string().uuid('Lead inválido.'),
  title: z.string().trim().min(3, 'Descreva a tarefa com ao menos 3 caracteres.').max(160),
  dueAt: z.coerce.date({ error: 'Informe uma data de retorno válida.' }),
  assignedUserId: z.string().uuid().nullable().optional(),
});

export const updateTaskBodySchema = z
  .object({
    completed: z.boolean().optional(),
    title: z.string().trim().min(3).max(160).optional(),
    dueAt: z.coerce.date({ error: 'Informe uma data de retorno válida.' }).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'Informe ao menos um campo para atualizar a tarefa.' });
