import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';
import { state } from './storage/state.js';
import { createRepository } from './storage/repository.js';
import { createSequentialService } from './sequential.js';
import { createApiRouter } from './apiRoutes.js';
import { createWebhookRouter } from './webhooks.js';
import { createDownloadRouter } from './downloadRoutes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '../..');
const frontendDist = path.join(root, 'frontend', 'dist');

export function createApp({ storage = state } = {}) {
  const repository = createRepository(storage);
  const sequential = createSequentialService(repository);
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
  app.get('/_/health', (req, res) => res.json({ status: 'ok' }));
  app.use('/api', createApiRouter(repository, sequential));
  app.use(createWebhookRouter(repository, sequential));
  app.use('/api', createDownloadRouter(repository));

  app.use(express.static(frontendDist));

  app.get(/.*/, (req, res, next) => {
    if (
      req.path.startsWith('/api') ||
      ['/answer', '/event', '/whatsapp', '/recordings'].includes(req.path) ||
      req.path.startsWith('/call-event/')
    ) {
      return next();
    }
    return res.sendFile(path.join(frontendDist, 'index.html'));
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const status = Number.isInteger(error.status) ? error.status : 500;
    if (status >= 500) console.error(error);
    return res.status(status).json({ error: status >= 500 ? 'Server error' : error.message });
  });
  return app;
}

export { createRepository, createSequentialService };
