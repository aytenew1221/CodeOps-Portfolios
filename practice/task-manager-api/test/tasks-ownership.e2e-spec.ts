import { Test } from '@nestjs/testing';
import { TasksService } from '../src/tasks/tasks.service';

describe('TasksService ownership', () => {
  let service: TasksService;
  beforeEach(async () => { const module = await Test.createTestingModule({ providers: [TasksService] }).compile(); service = module.get(TasksService); });
  it('returns only tasks owned by the requested user', () => {
    service.create('user-a', { title: 'Task A' }); service.create('user-b', { title: 'Task B' });
    expect(service.findForUser('user-a')).toHaveLength(1);
    expect(service.findForUser('user-a')[0].ownerId).toBe('user-a');
  });
  it('does not expose another user task by ID', () => {
    const task = service.create('user-a', { title: 'Private task' });
    expect(() => service.findOneForUser(task.id, 'user-b')).toThrow('Task not found');
  });
});
