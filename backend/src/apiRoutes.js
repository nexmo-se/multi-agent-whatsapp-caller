import express from 'express';
import multer from 'multer';
import { parse } from 'csv-parse/sync';
import { issueSession, requireAgent, requireDashboard } from './auth.js';
import { config } from './config.js';
import { createId, nowIso } from './utils.js';
import { normalizeCsvValue, validateAgentName, validateCustomerNumber } from './validation.js';
import { clientJwt, ensureVonageUser, sendPermissionRequest } from './vonage.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 }
});

function agentGuard(req, res, next) {
  if (!validateAgentName(req.params.agentName)) {
    return res.status(400).json({ error: 'Invalid agent name' });
  }
  return requireAgent(req, res, next);
}

function customerRecord(agentName, number) {
  return {
    agentName,
    phoneNumber: number,
    permissionStatus: 'unknown',
    callStatus: 'idle',
    updatedAt: nowIso()
  };
}

export function createApiRouter(repository, sequential) {
  const router = express.Router();

  router.post('/auth/dashboard', (req, res) => {
    if (req.body?.password !== config.dashboardPassword) {
      return res.status(401).json({ error: 'Invalid dashboard password' });
    }
    issueSession(res, { role: 'dashboard' });
    return res.json({ authenticated: true });
  });

  router.post('/auth/agent', async (req, res, next) => {
    try {
      const agentName = req.body?.agentName;
      if (!validateAgentName(agentName)) {
        return res.status(400).json({ error: 'Invalid agent name' });
      }
      if (req.body?.password !== config.agentPassword) {
        return res.status(401).json({ error: 'Invalid agent password' });
      }
      await ensureVonageUser(agentName);
      const jwt = clientJwt(agentName);
      issueSession(res, { role: 'agent', agentName });
      return res.json({ authenticated: true, agentName, jwt });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/auth/dashboard/logout', (req, res) => {
    res.clearCookie('waba_auth_dashboard');
    res.json({ authenticated: false });
  });


  router.post('/auth/agents/logout', (req, res) => {
    res.clearCookie('waba_auth_agent');
    res.json({ authenticated: false });
  });

  router.use('/agents/:agentName', agentGuard);

  router.get('/agents/:agentName/customers', async (req, res, next) => {
    try {
      return res.json({ items: await repository.listCustomers(req.params.agentName) });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/agents/:agentName/customers', async (req, res, next) => {
    try {
      const result = validateCustomerNumber(req.body?.phoneNumber);
      if (!result.valid) {
        return res.status(400).json({ error: 'Invalid customer number', reason: result.reason });
      }
      if (await repository.getCustomer(req.params.agentName, result.number)) {
        return res.status(409).json({ error: 'Duplicate customer number', reason: 'duplicate' });
      }
      const customer = await repository.saveCustomer(
        customerRecord(req.params.agentName, result.number)
      );
      return res.status(201).json({ customer });
    } catch (error) {
      return next(error);
    }
  });

    router.delete('/agents/:agentName/customers/:phoneNumber', async (req, res, next) => {
    try {
      const result = validateCustomerNumber(req.params.phoneNumber);
      if (!result.valid) {
        return res.status(400).json({ error: 'Invalid customer number', reason: result.reason });
      }
      const customer = await repository.getCustomer(req.params.agentName, result.number)
      if (!customer) {
        return res.status(409).json({ error: 'Customer Not Found', reason: 'not found' });
      }
      const deletedCustomer = await repository.deleteCustomer(req.params.agentName, result.number);
      return res.status(201).json({ customer: deletedCustomer });
    } catch (error) {
      return next(error);
    }
  });

  router.post(
    '/agents/:agentName/customers/upload',
    upload.single('file'),
    async (req, res, next) => {
      try {
        if (
          !req.file ||
          (!req.file.originalname.toLowerCase().endsWith('.csv') &&
            req.file.mimetype !== 'text/csv' &&
            req.file.mimetype !== 'application/vnd.ms-excel')
        ) {
          return res.status(400).json({ error: 'CSV file required' });
        }
        let rows;
        try {
          rows = parse(req.file.buffer.toString('utf8'), {
            relax_column_count: true,
            skip_empty_lines: true
          });
        } catch {
          return res.status(400).json({ error: 'Malformed CSV file' });
        }
        const added = [];
        const ignored = [];
        for (const row of rows) {
          const raw = normalizeCsvValue(row[0]);
          const result = validateCustomerNumber(raw);
          if (!result.valid) {
            ignored.push({ value: raw, reason: 'invalid' });
            continue;
          }
          if (await repository.getCustomer(req.params.agentName, result.number)) {
            ignored.push({ value: result.number, reason: 'duplicate' });
            continue;
          }
          added.push(
            await repository.saveCustomer(customerRecord(req.params.agentName, result.number))
          );
        }
        return res.status(201).json({
          addedCount: added.length,
          ignoredCount: ignored.length,
          added,
          ignored
        });
      } catch (error) {
        return next(error);
      }
    }
  );

  router.post('/agents/:agentName/customers/:number/permission', async (req, res, next) => {
    try {
      const result = validateCustomerNumber(req.params.number);
      if (!result.valid) return res.status(400).json({ error: 'Invalid customer number' });
      const customer = await repository.getCustomer(req.params.agentName, result.number);
      if (!customer) return res.status(404).json({ error: 'Customer not found' });
      await sendPermissionRequest(result.number);
      customer.permissionStatus = 'pending';
      customer.updatedAt = nowIso();
      await repository.saveCustomer(customer);
      return res.json({ customer });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/agents/:agentName/token', async (req, res, next) => {
    try {
      return res.json({
        jwt: clientJwt(req.params.agentName),
        agentName: req.params.agentName
      });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/agents/:agentName/calls/direct', async (req, res, next) => {
    try {
      const result = validateCustomerNumber(req.body?.customerNumber);
      if (!result.valid) return res.status(400).json({ error: 'Invalid customer number' });
      const call = await repository.saveCall({
        id: createId('call'),
        agentName: req.params.agentName,
        customerNumber: result.number,
        workflowType: 'direct',
        language: null,
        status: 'calling',
        startedAt: nowIso(),
        answeredAt: null,
        endedAt: null,
        duration: null,
        conversationId: null,
        uuid: null,
        jobId: null,
        failureReason: null,
        recording: null,
        transcription: null
      });
      await repository.updateCustomerCallStatus(req.params.agentName, result.number, 'calling');
      return res.status(201).json({ call });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/agents/:agentName/calls/:callId/failed', async (req, res, next) => {
    try {
      const call = await repository.updateCall(req.params.callId, {
        status: 'failed',
        endedAt: nowIso(),
        failureReason: 'Client SDK call failed'
      });
      if (!call || call.agentName !== req.params.agentName) {
        return res.status(404).json({ error: 'Call not found' });
      }
      await repository.updateCustomerCallStatus(req.params.agentName, call.customerNumber, 'failed');
      return res.json({ call });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/agents/:agentName/trigger', async (req, res, next) => {
    try {
      return res.status(201).json({
        job: await sequential.trigger(req.params.agentName),
        requestedCustomers: Array.isArray(req.body?.customers) ? req.body.customers.length : null
      });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/agents/:agentName/stop', async (req, res, next) => {
    try {
      return res.json({ job: await sequential.stop(req.params.agentName) });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/agents/:agentName/job', async (req, res, next) => {
    try {
      return res.json({ job: await repository.getJob(req.params.agentName) });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/dashboard/calls', requireDashboard, async (req, res, next) => {
    try {
      const page = Number.parseInt(req.query.page || '1', 10);
      const pageSize = Number.parseInt(req.query.pageSize || '10', 10);
      return res.json(
        await repository.listCalls(
          Number.isFinite(page) ? page : 1,
          Math.min(10, Math.max(1, Number.isFinite(pageSize) ? pageSize : 10))
        )
      );
    } catch (error) {
      return next(error);
    }
  });

  router.post('/dashboard/clear', async (req, res, next) => {
    try {
      return res.json({
        cleared: true,
        clearId: await repository.clearApplicationData()
      });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
