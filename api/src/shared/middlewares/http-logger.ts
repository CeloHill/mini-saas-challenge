import { randomUUID } from 'node:crypto';
import { pinoHttp } from 'pino-http';
import { logger } from '../logger.js';

const SAFE_REQUEST_ID = /^[A-Za-z0-9_-]{8,64}$/;

// Logs only id, method, URL and status, so cookies and bodies never reach the output.
export const httpLogger = pinoHttp({
  logger,
  // The Docker healthcheck polls /health every few seconds.
  autoLogging: { ignore: (req) => req.url === '/health' },
  genReqId: (req, res) => {
    const incoming = req.headers['x-request-id'];
    const id = typeof incoming === 'string' && SAFE_REQUEST_ID.test(incoming) ? incoming : randomUUID();
    res.setHeader('X-Request-Id', id);
    return id;
  },
  customLogLevel: (_req, res, err) =>
    err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
  serializers: {
    req: (req: { id: string; method: string; url: string }) => ({ id: req.id, method: req.method, url: req.url }),
    res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
  },
});
