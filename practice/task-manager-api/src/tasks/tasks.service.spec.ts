import { TasksService } from './tasks.service';

describe('TasksService', () => {
  let service: TasksService;
  beforeEach(() => { service = new TasksService(); });
  it('stores tasks for the owner and returns copies', () => {
    const created = service.create('u1', { title: 'My task' });
    expect(service.findForUser('u1')).toHaveLength(1);
    expect(service.findForUser('u2')).toHaveLength(0);
    created.title = 'Changed outside';
    expect(service.findOneForUser(created.id, 'u1').title).toBe('My task');
  });
  it('hides another user task as not found', () => {
    const created = service.create('u1', { title: 'Private task' });
    expect(() => service.findOneForUser(created.id, 'u2')).toThrow('Task not found');
  });
  it('updates and deletes only an owned task', () => {
    const created = service.create('u1', { title: 'Original' });
    expect(service.updateForUser(created.id, 'u1', { title: 'Updated' }).title).toBe('Updated');
    expect(service.deleteForUser(created.id, 'u1').message).toContain('deleted');
    expect(service.findForUser('u1')).toHaveLength(0);
  });
});
