import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { TaskRecord } from './task.interface';

@Injectable()
export class TasksService {
  private tasks: TaskRecord[] = [];
  create(ownerId: string, input: { title: string; description?: string }): TaskRecord {
    const now = new Date().toISOString();
    const task: TaskRecord = { id: randomUUID(), title: input.title, ...(input.description !== undefined ? { description: input.description } : {}), ownerId, createdAt: now, updatedAt: now };
    this.tasks.push(task); return { ...task };
  }
  findForUser(ownerId: string): TaskRecord[] { return this.tasks.filter(t => t.ownerId === ownerId).map(t => ({ ...t })); }
  findAll(): TaskRecord[] { return this.tasks.map(t => ({ ...t })); }
  findOneForUser(id: string, ownerId: string): TaskRecord {
    const task = this.tasks.find(t => t.id === id && t.ownerId === ownerId);
    if (!task) throw new NotFoundException('Task not found'); return { ...task };
  }
  updateForUser(id: string, ownerId: string, input: { title?: string; description?: string }): TaskRecord {
    const task = this.tasks.find(t => t.id === id && t.ownerId === ownerId);
    if (!task) throw new NotFoundException('Task not found');
    if (input.title !== undefined) task.title = input.title;
    if (input.description !== undefined) task.description = input.description;
    task.updatedAt = new Date().toISOString(); return { ...task };
  }
  deleteForUser(id: string, ownerId: string): { message: string } {
    const index = this.tasks.findIndex(t => t.id === id && t.ownerId === ownerId);
    if (index < 0) throw new NotFoundException('Task not found');
    this.tasks.splice(index, 1); return { message: 'Task deleted successfully' };
  }
}
