import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryState } from '../src/storage/memory.js';
import { createRepository } from '../src/storage/repository.js';
import { createSequentialService } from '../src/sequential.js';

test('empty approved queue completes without a Vonage call', async () => {
  const service = createSequentialService(createRepository(createMemoryState()));
  const job = await service.trigger('empty-agent');
  assert.equal(job.status, 'completed');
  assert.equal(job.queue.length, 0);
});
