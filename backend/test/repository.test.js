import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryState } from '../src/storage/memory.js';
import { createRepository } from '../src/storage/repository.js';

test('customers and calls remain separated and calls paginate newest first', async () => {
  const repository = createRepository(createMemoryState());
  await repository.saveCustomer({
    agentName: 'one',
    phoneNumber: '6591111111',
    permissionStatus: 'unknown'
  });
  await repository.saveCustomer({
    agentName: 'two',
    phoneNumber: '6591111111',
    permissionStatus: 'approved'
  });
  assert.equal((await repository.listCustomers('one')).length, 1);
  assert.equal((await repository.listCustomers('two'))[0].permissionStatus, 'approved');
  await repository.saveCall({
    id: 'old',
    agentName: 'one',
    customerNumber: '6591111111',
    startedAt: '2024-01-01T00:00:00.000Z',
    status: 'completed'
  });
  await repository.saveCall({
    id: 'new',
    agentName: 'two',
    customerNumber: '6591111111',
    startedAt: '2025-01-01T00:00:00.000Z',
    status: 'calling'
  });
  const page = await repository.listCalls(1, 1);
  assert.deepEqual(page.items.map((item) => item.id), ['new']);
  assert.equal(page.totalItems, 2);
  assert.equal(page.totalPages, 2);
});

test('clear removes application-managed records', async () => {
  const repository = createRepository(createMemoryState());
  await repository.saveCustomer({
    agentName: 'one',
    phoneNumber: '6591111111',
    permissionStatus: 'unknown'
  });
  await repository.saveJob({ agentName: 'one', id: 'job', status: 'running' });
  await repository.clearApplicationData();
  assert.deepEqual(await repository.listCustomers('one'), []);
  assert.equal(await repository.getJob('one'), null);
});
