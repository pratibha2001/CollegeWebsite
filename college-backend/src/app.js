import express from 'express';
import pool from './config/db.js';
import authRoutes from './modules/common/auth.routes.js';
import admissionRoutes from './modules/admission/admission.routes.js';
import paymentRoutes from './modules/payments/payment.routes.js';
import studentRoutes from './modules/student/student.routes.js';
import alumniRoutes from './modules/alumni/alumni.routes.js';
import { requestIdMiddleware } from './shared/context.js';
import auditRoutes from './modules/common/audit.routes.js';

const app = express();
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

export default app;