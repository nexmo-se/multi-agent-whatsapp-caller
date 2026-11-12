import express from 'express';
import { publicUrl } from './config.js';
import { createId, nowIso } from './utils.js';
import { validateAgentName } from './validation.js';
import { config } from './config.js';


const customData = (body) => {
  const raw = body?.custom_data ?? body?.customData ?? {};
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }
  return raw || {};
};

function withRecording() {
  return {
    action: 'record',
    eventUrl: [publicUrl('/recordings')],
    format: 'mp3',
    transcription: { eventUrl: [publicUrl('/recordings')], language: 'en-US' }
  };
}

function duration(startedAt, endedAt) {
  if (!startedAt || !endedAt) return null;
  const seconds = Math.round((Date.parse(endedAt) - Date.parse(startedAt)) / 1000);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : null;
}

function eventStatus(body) {
  const status = String(body?.status || body?.call_status || '').toLowerCase();
  if (['started', 'ringing'].includes(status)) return 'calling';
  if (['answered', 'in_call', 'in-call'].includes(status)) return 'in-call';
  if (['completed', 'hangup', 'disconnected'].includes(status)) return 'completed';
  if (['rejected', 'declined'].includes(status)) return 'rejected';
  if (['busy'].includes(status)) return 'failed';
  if (['timeout', 'no_answer', 'no-answer', 'failed', 'unanswered'].includes(status)) {
    return 'failed';
  }
  return null;
}

export function createWebhookRouter(repository, sequential) {
  const router = express.Router();

  router.all('/answer', async (req, res, next) => {
    try {
      const body = req.body || {};
      const data = { ...customData(body), ...req.query };
      const agentName = data.agentName || data.agent_name;
      const customerNumber = data.customerNumber || data.customer_number || data.to;
      const workflowType = data.workflowType || data.workflow_type || 'direct';
      const callId = data.callId || data.call_id;
      const uuid = body.uuid || body.call_uuid || req.query.uuid || req.query.call_uuid;

      let call = callId
        ? await repository.getCall(callId)
        : await repository.findCallByUuid(uuid);
      if (!call && agentName && customerNumber) {
        call = await repository.saveCall({
          id: callId || createId('call'),
          agentName,
          customerNumber,
          workflowType,
          language: null,
          status: 'calling',
          startedAt: nowIso(),
          answeredAt: null,
          endedAt: null,
          duration: null,
          conversationId: body.conversation_uuid || null,
          uuid: uuid || null,
          jobId: data.jobId || null,
          failureReason: null,
          recording: null,
          transcription: null
        });
      }
      if (call) {
        await repository.updateCall(call.id, {
          uuid: uuid || call.uuid,
          conversationId: body.conversation_uuid || call.conversationId,
          status: workflowType === 'sequential' ? 'in-call' : 'calling',
          answeredAt: nowIso()
        });
        await repository.updateCustomerCallStatus(
          call.agentName,
          call.customerNumber,
          workflowType === 'sequential' ? 'in-call' : 'calling'
        );
      }

      if (workflowType === 'sequential' && validateAgentName(agentName)) {
        const retry = Number.parseInt(data.retry || '0', 10) || 0;
        return res.json([
          withRecording(),
          {
            action: 'talk',
            text: 'This is a call from WealthBridge. Press 1 for English or press 2 for Malay.',
            bargeIn: true
          },
          {
            action: 'input',
            type: ['dtmf'],
            dtmf: { maxDigits: 1, timeOut: 5 },
            eventUrl: [
              publicUrl(
                `/call-event/${encodeURIComponent(agentName)}?callId=${encodeURIComponent(
                  call?.id || callId || ''
                )}&phase=menu&retry=${retry}`
              )
            ],
            eventMethod: 'POST'
          }
        ]);
      }

      return res.json([
        {
          action: 'talk',
          text: "Please wait while we connect you to the user."
        },
         withRecording(),
        {
          action: 'connect',
          from: config.whatsappFrom,
          endpoint: [{ type: 'whatsapp', number: customerNumber }]
        }
      ]);
    } catch (error) {
      return next(error);
    }
  });

  router.post('/status', async (req, res, next) => {
    console.log("message status: ", req.body)
     return res.sendStatus(204);
  })

  router.post('/inbound', async (req, res, next) => {
    console.log("message inbound: ", req.body)
     return res.sendStatus(204);
  })

    router.post('/rtc-event', async (req, res, next) => {
    console.log("rtc event: ", req.body)
     return res.sendStatus(204);
  })

  router.post('/event', async (req, res, next) => {
    try {
      const body = req.body || {};
      const eventType = body.event || "";

      console.log("voice event", body)

      if (body.message_uuid && body.to && body.from == config.whatsappFrom && body.status == "rejected") {
        const customers = await repository.findCustomersByNumber(body.to.replace(/^\+/, ''));
            await Promise.all(
              customers.map(async (customer) =>
                repository.saveCustomer({ ...customer, permissionStatus: "failed", updatedAt: nowIso() })
              )
            );
          return res.sendStatus(204);
      }

      if (eventType == "call_permission_reply") {
        const from = body.from || body.sender?.number || body.whatsapp?.number;
        const permissionStatus = body.status || body.sender?.status || body.whatsapp?.status;
        if (!from || !permissionStatus) return res.sendStatus(204);
        const customers = await repository.findCustomersByNumber(from.replace(/^\+/, ''));
        await Promise.all(
          customers.map(async (customer) =>
            repository.saveCustomer({ ...customer, permissionStatus, updatedAt: nowIso() })
          )
        );
        return res.sendStatus(204);
      }
      
      const uuid = body.uuid || body.call_uuid || body.callUuid;
      const callId = customData(body).callId || body.call_id;
      const call = callId
        ? await repository.getCall(callId)
        : await repository.findCallByUuid(uuid);
      if (!call) return res.sendStatus(204);
      const eventKey =
        body.event_uuid || `${uuid || call.id}:${body.status || body.call_status}:${body.timestamp || ''}`;
      if (await repository.eventSeen(eventKey)) return res.sendStatus(204);
      await repository.markEvent(eventKey);
      const status = eventStatus(body);
      const endedAt =
        status && ['completed', 'failed', 'rejected'].includes(status)
          ? body.timestamp || nowIso()
          : null;
      const updates = {
        uuid: uuid || call.uuid,
        conversationId: body.conversation_uuid || call.conversationId
      };
      if (status) updates.status = status;
      if (endedAt) {
        updates.endedAt = endedAt;
        updates.duration = body.duration || duration(call.startedAt, endedAt);
      }

      await repository.updateCall(call.id, updates);
      if (status) await repository.updateCustomerCallStatus(call.agentName, call.customerNumber, status);
      if (status && sequential.terminal.has(status) && call.workflowType === 'sequential') {
        await sequential.finishCall(call.agentName, call.id, status, {
          endedAt,
          duration: updates.duration
        });
      }
      return res.sendStatus(204);
    } catch (error) {
      return next(error);
    }
  });

  router.post('/recordings', async (req, res, next) => {
    try {
      const body = req.body || {};
      const uuid = body.uuid || body.call_uuid || body.conversation_uuid;
      const callId = body.call_id || body.callId;
      const call = callId
        ? await repository.getCall(callId)
        : await repository.findCallByUuid(uuid);
      if (!call) return res.sendStatus(202);
      const recordingUrl = body.recording_url || body.recordingUrl;
      const transcriptionUrl = body.transcription_url || body.transcriptionUrl;
      if (recordingUrl) {
        const recording = {
          id: body.recording_uuid || createId('recording'),
          callId: call.id,
          agentName: call.agentName,
          customerNumber: call.customerNumber,
          url: recordingUrl,
          timestamp: body.timestamp || nowIso(),
          metadata: body
        };
        await repository.saveRecording(recording);
        await repository.updateCall(call.id, { recording });
      }
      if (transcriptionUrl) {
        const transcription = {
          id: body.transcription_uuid || createId('transcription'),
          callId: call.id,
          agentName: call.agentName,
          customerNumber: call.customerNumber,
          url: transcriptionUrl,
          timestamp: body.timestamp || nowIso(),
          metadata: body
        };
        await repository.saveRecording(transcription);
        await repository.updateCall(call.id, { transcription });
      }
      return res.sendStatus(204);
    } catch (error) {
      return next(error);
    }
  });

  router.post('/call-event/:agentName', async (req, res, next) => {
    try {
      const agentName = req.params.agentName;
      if (!validateAgentName(agentName)) {
        return res.status(400).json({ error: 'Invalid agent name' });
      }
      const callId = req.query.callId || req.body?.callId;
      const call = callId ? await repository.getCall(callId) : null;
      if (!call || call.agentName !== agentName) return res.sendStatus(204);
      const digits = String(
        req.body?.dtmf?.digits || req.body?.dtmf?.digit || req.body?.digits || ''
      );
      const retry = Number.parseInt(req.query.retry || '0', 10) || 0;
      if (digits === '1' || digits === '2') {
        const language = digits === '1' ? 'english' : 'malay';
        await repository.updateCall(call.id, { language, status: 'calling' });
        return res.json([
          {
            action: 'talk',
            text:
              digits === '1'
                ? 'Please wait while we connect you to an agent.'
                : 'Sila tunggu sementara kami menyambungkan panggilan anda kepada ejen.'
          },
          {
            action: 'connect',
            from: call.customerNumber,
            endpoint: [{ type: 'app', user: agentName }]
          }
        ]);
      }
      if (retry < 1) {
        return res.json([
          {
            action: 'talk',
            text: 'This is a call from WealthBridge. Press 1 for English or press 2 for Malay.'
          },
          {
            action: 'input',
            type: ['dtmf'],
            dtmf: { maxDigits: 1, timeOut: 5 },
            eventUrl: [
              publicUrl(
                `/call-event/${encodeURIComponent(agentName)}?callId=${encodeURIComponent(
                  call.id
                )}&phase=menu&retry=1`
              )
            ],
            eventMethod: 'POST'
          }
        ]);
      }
      await sequential.finishCall(agentName, call.id, 'failed', {
        failureReason: 'No valid DTMF response'
      });
      return res.json([]);
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
