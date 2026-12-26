import 'dotenv/config';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import pool from '../src/config/db.js';

// skip OTP: sign a token for an existing user, like /otp/verify does
const tokenFor = (userId) => jwt.sign({ sub: String(userId), roles: [] }, process.env.JWT_SECRET, { expiresIn: '5m' });
const userIdByEmail = async (email) =>
  (await pool.query(`select "UserId" from "Common"."Users" where "Email" = $1`, [email])).rows[0].UserId;

after(() => pool.end());

test('unknown route gives 404', async () => {
  const res = await request(app).get('/api/nope');
  assert.equal(res.status, 404);
});

test('protected route without token gives 401', async () => {
  const res = await request(app).get('/api/student/me');
  assert.equal(res.status, 401);
});

test('garbage token gives 401', async () => {
  const res = await request(app).get('/api/student/me').set('Authorization', 'Bearer abc.def.ghi');
  assert.equal(res.status, 401);
});

test('applicant cannot open the staff review queue (403)', async () => {
  const res = await request(app).get('/api/admission/review/queue').set('Authorization', `Bearer ${tokenFor(7)}`);
  assert.equal(res.status, 403);
});

test('officer can open the review queue', async () => {
  const id = await userIdByEmail('officer@college.test');
  const res = await request(app).get('/api/admission/review/queue').set('Authorization', `Bearer ${tokenFor(id)}`);
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.body));
});

test('bad date of birth is rejected before anything is saved', async () => {
  const res = await request(app)
    .put('/api/admission/applications/2/personal')
    .set('Authorization', `Bearer ${tokenFor(7)}`)
    .send({ fullName: 'X', dateOfBirth: '16-08-1998', guardianName: 'Y', guardianMobile: '9876500011' });
  assert.equal(res.status, 400);
  assert.match(JSON.stringify(res.body), /dateOfBirth/);
});

test('responses carry security headers and a request id', async () => {
  const res = await request(app).get('/api/nope');
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
  assert.equal(res.headers['x-powered-by'], undefined);
  assert.ok(res.headers['x-request-id']);
});