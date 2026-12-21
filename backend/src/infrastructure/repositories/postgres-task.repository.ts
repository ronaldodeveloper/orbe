import { query } from '../database/postgres.pool';
import type {
  CreateTaskInput,
  TaskPatch,
  TaskRepository,
} from '../../domain/repositories/task.repository';
import type { Task } from '../../domain/entities/crm';

interface TaskRow {
  id: string;
  brand_id: string;
  lead_id: string;
  assigned_user_id: string | null;
  assigned_user_name: string | null;
  title: string;
  due_at: Date;
  completed_at: Date | null;
  created_at: Date;
}

const TASK_SELECT = `
  SELECT t.id, t.brand_id, t.lead_id, t.assigned_user_id, u.name AS assigned_user_name,
         t.title, t.due_at, t.completed_at, t.created_at
  FROM tasks t
  LEFT JOIN users u ON u.id = t.assigned_user_id
`;

function mapTask(row: TaskRow): Task {
  return {
    id: row.id,
    brandId: row.brand_id,
    leadId: row.lead_id,
    assignedUserId: row.assigned_user_id,
    assignedUserName: row.assigned_user_name,
    title: row.title,
    dueAt: new Date(row.due_at),
    completedAt: row.completed_at ? new Date(row.completed_at) : null,
    createdAt: new Date(row.created_at),
  };
}

export class PostgresTaskRepository implements TaskRepository {
  async listByLead(leadId: string, brandId: string): Promise<Task[]> {
    const result = await query<TaskRow>(
      `${TASK_SELECT}
       WHERE t.lead_id = $1 AND t.brand_id = $2
       ORDER BY (t.completed_at IS NULL) DESC, t.due_at ASC`,
      [leadId, brandId],
    );
    return result.rows.map(mapTask);
  }

  async findById(id: string): Promise<Task | null> {
    const result = await query<TaskRow>(`${TASK_SELECT} WHERE t.id = $1 LIMIT 1`, [id]);
    return result.rows[0] ? mapTask(result.rows[0]) : null;
  }

  async create(input: CreateTaskInput): Promise<Task> {
    const result = await query<{ id: string }>(
      `INSERT INTO tasks (brand_id, lead_id, assigned_user_id, title, due_at, created_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [input.brandId, input.leadId, input.assignedUserId, input.title, input.dueAt, input.createdBy],
    );
    const task = await this.findById(result.rows[0].id);
    if (!task) throw new Error('Falha ao carregar tarefa criada.');
    return task;
  }

  async update(id: string, brandId: string, patch: TaskPatch): Promise<Task | null> {
    const sets: string[] = [];
    const params: unknown[] = [];
    let index = 1;
    if (patch.title !== undefined) {
      sets.push(`title = $${index++}`);
      params.push(patch.title);
    }
    if (patch.dueAt !== undefined) {
      sets.push(`due_at = $${index++}`);
      params.push(patch.dueAt);
    }
    if (patch.assignedUserId !== undefined) {
      sets.push(`assigned_user_id = $${index++}`);
      params.push(patch.assignedUserId);
    }
    if (patch.completed !== undefined) {
      sets.push(`completed_at = ${patch.completed ? 'NOW()' : 'NULL'} `);
    }
    if (sets.length === 0) {
      const current = await this.findById(id);
      return current && current.brandId === brandId ? current : null;
    }
    sets.push('updated_at = NOW()');
    params.push(id, brandId);
    const result = await query<{ id: string }>(
      `UPDATE tasks SET ${sets.join(', ')}
       WHERE id = $${index} AND brand_id = $${index + 1}
       RETURNING id`,
      params,
    );
    if (!result.rows[0]) return null;
    return this.findById(id);
  }
}
