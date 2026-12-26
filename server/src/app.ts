import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { getHealth } from './controllers/health.controller.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';
import { apiRateLimiter } from './middleware/rateLimit.middleware.js';
import { sanitizeInput } from './middleware/sanitize.middleware.js';
import { adminRouter } from './routes/admin.routes.js';
import { appointmentRouter } from './routes/appointment.routes.js';
import { authRouter } from './routes/auth.routes.js';
import { doctorRouter } from './routes/doctor.routes.js';
import { patientRouter } from './routes/patient.routes.js';
import { paymentRouter } from './routes/payment.routes.js';
import { prescriptionRouter } from './routes/prescription.routes.js';

function resolveAllowedOrigins(): string[] {
  const configured = env.CLIENT_URL.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  const renderOrigin = process.env.RENDER_EXTERNAL_URL?.trim();
  if (renderOrigin && !configured.includes(renderOrigin)) {
    configured.push(renderOrigin);
  }
  return configured;
}

function resolveClientDistDir(): string | null {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(currentDir, '../../client/dist'),
    path.resolve(currentDir, '../../../client/dist'),
    path.resolve(process.cwd(), '../client/dist'),
    path.resolve(process.cwd(), 'client/dist'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return null;
}

/**
 * Builds and configures the Express application without binding a network port.
 */
export function createApp(): Express {
  const app = express();
  const allowedOrigins = resolveAllowedOrigins();
  const clientDistDir = resolveClientDistDir();
  const shouldServeClient = (env.SERVE_CLIENT ?? env.NODE_ENV === 'production') && clientDistDir !== null;

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      frameguard: false,
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
          imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
          connectSrc: ["'self'", ...allowedOrigins],
          frameSrc: ["'self'", 'blob:'],
          objectSrc: ["'self'", 'blob:'],
          frameAncestors: ["'self'", ...allowedOrigins],
        },
      },
    })
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  app.use(
    compression({
      threshold: 1024,
      level: 6,
      filter: (req, res) => {
        if (req.path.endsWith('/pdf')) return false;
        return compression.filter(req, res);
      },
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  if (env.NODE_ENV !== 'test') {
    app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));
  }

  app.use(sanitizeInput);

  app.get('/healthz', getHealth);

  app.use('/api', apiRateLimiter);
  app.use('/api/auth', authRouter);
  app.use('/api/doctors', doctorRouter);
  app.use('/api/patients', patientRouter);
  app.use('/api/appointments', appointmentRouter);
  app.use('/api/prescriptions', prescriptionRouter);
  app.use('/api/payments', paymentRouter);
  app.use('/api/admin', adminRouter);

  if (shouldServeClient && clientDistDir) {
    const assetsDir = path.join(clientDistDir, 'assets');
    if (fs.existsSync(assetsDir)) {
      app.use('/assets', express.static(assetsDir, { maxAge: '365d', immutable: true }));
    }
    app.use(express.static(clientDistDir, { index: false, maxAge: '7d' }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path === '/healthz') {
        next();
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
