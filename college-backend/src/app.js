import express from 'express';
import pool from './config/db.js';
import authRoutes from './modules/common/auth.routes.js';
import admissionRoutes from './modules/admission/admission.routes.js';
import paymentRoutes from './modules/payments/payment.routes.js';
import studentRoutes from './modules/student/student.routes.js';
import alumniRoutes from './modules/alumni/alumni.routes.js';
import { requestIdMiddleware } from './shared/context.js';
import auditRoutes from './modules/common/audit.routes.js';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';

const app = express();
app.disable('x-powered-by');
app.use(helmet());                       // safe default security headers
app.use(cors({ origin: (process.env.CORS_ORIGIN ?? 'http://localhost:5173').split(',') }));

// OTP costs money (SMS) and can be brute-forced: 5 tries per 15 min per IP
const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 5,
  standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: 'Too many OTP attempts, try again in 15 minutes' },
});
app.use('/api/auth/otp', otpLimiter);

// everything else: generous cap against scripts hammering the API
app.use('/api', rateLimit({ windowMs: 60 * 1000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false }));
// app.use(express.json());
app.use(express.json({ verify: (req, res, buf) => { req.rawBody = buf; } }));

app.use(requestIdMiddleware);

app.get('/health', (req, res) => res.json({ ok: true }));

app.get('/health/db', async (req, res) => {
  const result = await pool.query('select count(*) from "Common"."Roles"');
  //ye query ka result show kr paara - so ye means db connection is working fine
  res.json(result.rows[0]);
});

app.use('/api/auth', authRoutes);
app.use('/api/admission', admissionRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/student', studentRoutes);
app.use('/api/alumni', alumniRoutes);

app.use((err, req, res, next) => {
  if (err.name === 'MulterError') return res.status(400).json({ error: err.message });
  if (!err.status) console.error(err);
  res.status(err.status || 500).json({ error: err.status ? err.message : 'Server error' });
});

app.use('/api/audit', auditRoutes);
app.use((err, req, res, next) => {
  const status = err.status ?? 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Something went wrong' : err.message });
});

export default app;