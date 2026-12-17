import { Router } from 'express';
import { login, logout, me, refresh, register } from './controller.js';
import { authenticate } from './middleware.js';

export const authRouter = Router();

authRouter.post('/register', register);
authRouter.post('/login', login);
authRouter.post('/refresh', refresh);
authRouter.post('/logout', logout);
authRouter.get('/me', authenticate, me);
