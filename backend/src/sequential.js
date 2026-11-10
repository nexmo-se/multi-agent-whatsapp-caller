import { createId, nowIso } from './utils.js';
import { createWhatsAppCall, hangupCall } from './vonage.js';

const locks = new Map();

async function locked(agentName, work) {
  const previous = locks.get(agentName) || Promise.resolve();
  let release;
  const next = new Promise((resolve) => {
    release = resolve;
  });
  const queued = previous.then(() => next);
  locks.set(agentName, queued);
  await previous;

  try {
    return await work();
  } finally {
    release();
    if (locks.get(agentName) === queued) locks.delete(agentName);
  }
}

export function createSequentialService(repository) {
  const terminal = new Set(['completed', 'failed', 'rejected', 'cancelled', 'no-answer', 'busy']);

  async function advanceUnlocked(agentName) {
    const job = await repository.getJob(agentName);
    if (!job || job.status !== 'running' || job.currentCallId) return job;

    while (job.position < job.queue.length) {
      const number = job.queue[job.position];
      job.position += 1;
      const customer = await repository.getCustomer(agentName, number);
      // TODO:
      // if (!customer || customer.permissionStatus !== 'approved') continue;
      if (!customer) continue;

      const call = await repository.saveCall({
        id: createId('call'),
        agentName,
        customerNumber: number,
        workflowType: 'sequential',
        language: null,
        status: 'calling',
        startedAt: nowIso(),
        answeredAt: null,
        endedAt: null,
        duration: null,
        conversationId: null,
        uuid: null,
        jobId: job.id,
        failureReason: null,
        recording: null,
        transcription: null
      });
      job.currentCallId = call.id;
      await repository.saveJob(job);
      await repository.updateCustomerCallStatus(agentName, number, 'calling');

      try {
        const response = await createWhatsAppCall({
          agentName,
          customerNumber: number,
          workflowType: 'sequential',
          callId: call.id
        });
        await repository.updateCall(call.id, {
          uuid: response?.uuid || response?.call_uuid || null,
          conversationId: response?.conversation_uuid || null
        });
      } catch (error) {
        await repository.updateCall(call.id, {
          status: 'failed',
          endedAt: nowIso(),
          failureReason: error.message
        });
        await repository.updateCustomerCallStatus(agentName, number, 'failed');
        job.currentCallId = null;
        await repository.saveJob(job);
        continue;
      }
      return repository.getJob(agentName);
    }

    job.status = 'completed';
    job.currentCallId = null;
    job.finishedAt = nowIso();
    await repository.saveJob(job);
    return job;
  }

  return {
    async trigger(agentName) {
      return locked(agentName, async () => {
        const existing = await repository.getJob(agentName);
        if (existing?.status === 'running') {
          const error = new Error('A sequential job is already running for this agent');
          error.status = 409;
          throw error;
        }
        // TODO:
        // const approved = (await repository.listCustomers(agentName))
        //   .filter((customer) => customer.permissionStatus === 'approved')
        //   .map((customer) => customer.phoneNumber);

        const approved = (await repository.listCustomers(agentName))
          // .filter((customer) => customer.permissionStatus === 'approved')
          .map((customer) => customer.phoneNumber);
        const job = await repository.saveJob({
          id: createId('job'),
          agentName,
          status: 'running',
          queue: approved,
          position: 0,
          currentCallId: null,
          startedAt: nowIso(),
          finishedAt: null,
          stopReason: null
        });
        if (approved.length === 0) {
          job.status = 'completed';
          job.finishedAt = nowIso();
          await repository.saveJob(job);
          return job;
        }
        return advanceUnlocked(agentName);
      });
    },
    async stop(agentName) {
      return locked(agentName, async () => {
        const job = await repository.getJob(agentName);
        if (!job || job.status !== 'running') return job;
        job.status = 'stopped';
        job.stopReason = 'Stopped by agent';
        job.finishedAt = nowIso();
        const current = job.currentCallId ? await repository.getCall(job.currentCallId) : null;
        await repository.saveJob(job);
        if (current?.uuid) {
          try {
            await hangupCall(current.uuid);
          } catch {
            /* webhook will reconcile a remote terminal state */
          }
        }
        if (current) {
          await repository.updateCall(current.id, {
            status: 'cancelled',
            endedAt: nowIso(),
            failureReason: 'Sequential job stopped'
          });
        }
        return repository.getJob(agentName);
      });
    },
    async advance(agentName) {
      return locked(agentName, () => advanceUnlocked(agentName));
    },
    async finishCall(agentName, callId, status, details = {}) {
      return locked(agentName, async () => {
        const job = await repository.getJob(agentName);
        if (!job || job.currentCallId !== callId) return job;
        await repository.updateCall(callId, {
          status,
          endedAt: details.endedAt || nowIso(),
          failureReason: details.failureReason || null,
          duration: details.duration ?? null
        });
        const currentCall = await repository.getCall(callId);
        if (currentCall) {
          await repository.updateCustomerCallStatus(agentName, currentCall.customerNumber, status);
        }
        job.currentCallId = null;
        await repository.saveJob(job);
        return advanceUnlocked(agentName);
      });
    },
    terminal
  };
}
