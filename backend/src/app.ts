import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { Role } from '@repo/shared';
import { authRouter } from './auth/index.js';
import { env } from './config/env.js';
import { UPLOADS_DIR } from './middleware/upload.js';
import { adminRouter, complaintsRouter, notificationsRouter, wardsRouter } from './routes/index.js';

export const app = express();

app.use(cors({ origin: env.corsOrigin, credentials: true }));
app.use(express.json());
app.use(cookieParser());
app.use('/uploads', express.static(UPLOADS_DIR));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    environment: env.nodeEnv,
    roles: Object.values(Role),
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRouter);
app.use('/api/admin', adminRouter);
app.use('/api/wards', wardsRouter);
app.use('/api/complaints', complaintsRouter);
app.use('/api/notifications', notificationsRouter);
