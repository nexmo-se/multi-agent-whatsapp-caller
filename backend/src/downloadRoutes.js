import express from 'express';
import { Readable } from 'node:stream';
import { requireDashboard } from './auth.js';
import { downloadProtectedResource } from './vonage.js';

export function createDownloadRouter(repository) {
  const router = express.Router();

  router.get('/recordings/:id/download', requireDashboard, async (req, res, next) => {
    try {
      const recording = await repository.getRecording(req.params.id);
      if (
        !recording ||
        !recording.url ||
        !recording.id.startsWith('recording_')
      ) {
        return res.status(404).json({ error: 'Recording not found' });
      }
      const response = await downloadProtectedResource(recording.url);
      res.setHeader('Content-Type', response.headers.get('content-type') || 'audio/mpeg');
      res.setHeader('Content-Disposition', `attachment; filename="${recording.id}.mp3"`);
      return Readable.fromWeb(response.body).pipe(res);
    } catch (error) {
      return next(error);
    }
  });

  router.get('/transcriptions/:id/download', requireDashboard, async (req, res, next) => {
    try {
      const transcription = await repository.getRecording(req.params.id);
      if (
        !transcription ||
        !transcription.url ||
        !transcription.id.startsWith('transcription_')
      ) {
        return res.status(404).json({ error: 'Transcription not found' });
      }
      const response = await downloadProtectedResource(transcription.url);
      res.setHeader('Content-Type', response.headers.get('content-type') || 'text/plain');
      res.setHeader('Content-Disposition', `attachment; filename="${transcription.id}.txt"`);
      return Readable.fromWeb(response.body).pipe(res);
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
