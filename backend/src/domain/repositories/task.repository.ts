import type { Task } from '../entities/crm';

export interface CreateTaskInput {
  brandId: string;
  leadId: string;
  assignedUserId: string | null;
  title: string;
  dueAt: Date;
  createdBy: string | null;
}

export interface TaskPatch {
  title?: string;
  dueAt?: Date;
  assignedUserId?: string | null;
  completed?: boolean;
}

export interface TaskRepository {
  listByLead(leadId: string, brandId: string): Promise<Task[]>;
  findById(id: string): Promise<Task | null>;
  create(input: CreateTaskInput): Promise<Task>;
  update(id: string, brandId: string, patch: TaskPatch): Promise<Task | null>;
}
