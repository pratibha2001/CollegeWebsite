import pool from '../../config/db.js';
import { httpError } from '../../shared/errors.js';
import { audit } from '../common/audit.service.js';

const TYPES = ['FullTime', 'Internship', 'Contract', 'PartTime'];
const MAX_PENDING = 5;

function checkText(name, value, max, required = false) {
  if (value === undefined || value === null || value === '') {
    if (required) throw httpError(400, `${name} is required`);
    return null;
  }
  if (typeof value !== 'string' || value.trim().length > max) throw httpError(400, `${name} must be text up to ${max} characters`);
  return value.trim();
}

export async function postJob(userId, body = {}) {
  const company = checkText('companyName', body.companyName, 150, true);
  const title = checkText('title', body.title, 150, true);
  const description = checkText('description', body.description, 5000);
  const location = checkText('location', body.location, 100);
  const applyUrl = checkText('applyUrl', body.applyUrl, 300);
  if (applyUrl && !/^https:\/\/\S+$/.test(applyUrl)) throw httpError(400, 'applyUrl must start with https://');
  if (!TYPES.includes(body.employmentType)) throw httpError(400, `employmentType must be one of ${TYPES.join(', ')}`);
  if (body.expiresOn !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(body.expiresOn)) throw httpError(400, 'expiresOn must be YYYY-MM-DD');

  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query(`select 1 from "Common"."Users" where "UserId" = $1 for update`, [userId]);

    const { rows: [alum] } = await client.query(
      `select 1 from "Alumni"."AlumniProfiles" where "UserId" = $1 and "VerificationStatus" = 'Verified'`, [userId]);
    if (!alum) throw httpError(403, 'Only verified alumni can post jobs');

    const { rows: [{ pending }] } = await client.query(
      `select count(*)::int as pending from "Alumni"."JobPostings" where "PostedByUserId" = $1 and "Status" = 'Pending'`,
      [userId]);
    if (pending >= MAX_PENDING) throw httpError(409, `You already have ${MAX_PENDING} posts waiting for approval`);

    const { rows: [job] } = await client.query(
      `insert into "Alumni"."JobPostings"
         ("PostedByUserId","CompanyName","Title","Description","Location","EmploymentType","ApplyUrl","ExpiresOn")
       select $1, $2, $3, $4, $5, $6, $7, coalesce($8::date, current_date + 30)
        where coalesce($8::date, current_date + 30) between current_date and current_date + 90
       returning "JobPostingId", "Status", "ExpiresOn"`,
      [userId, company, title, description, location, body.employmentType, applyUrl, body.expiresOn ?? null]);
    if (!job) throw httpError(400, 'expiresOn must be between today and 90 days from now');

    await client.query('commit');
    return job;
  } catch (e) {
    await client.query('rollback'); throw e;
  } finally { client.release(); }
}

export async function listOpenJobs({ q, employmentType }) {
  const where = [`j."Status" = 'Approved'`, `(j."ExpiresOn" is null or j."ExpiresOn" >= current_date)`];
  const vals = [];
  if (employmentType) {
    if (!TYPES.includes(employmentType)) throw httpError(400, `employmentType must be one of ${TYPES.join(', ')}`);
    vals.push(employmentType); where.push(`j."EmploymentType" = $${vals.length}`);
  }
  if (q) {
    vals.push('%' + String(q).slice(0, 100).replace(/[%_\\]/g, '\\$&') + '%');
    where.push(`(j."Title" ilike $${vals.length} or j."CompanyName" ilike $${vals.length})`);
  }
  const { rows } = await pool.query(
    `select j."JobPostingId", j."CompanyName", j."Title", j."Description", j."Location", j."EmploymentType",
            j."ApplyUrl", j."ExpiresOn", u."FullName" as "postedBy"
       from "Alumni"."JobPostings" j join "Common"."Users" u on u."UserId" = j."PostedByUserId"
      where ${where.join(' and ')}
      order by j."CreatedAt" desc limit 50`, vals);
  return rows;
}

export async function listMyJobs(userId) {
  const { rows } = await pool.query(
    `select "JobPostingId", "CompanyName", "Title", "Status", "ExpiresOn", "CreatedAt"
       from "Alumni"."JobPostings" where "PostedByUserId" = $1 order by "CreatedAt" desc`, [userId]);
  return rows;
}

export async function moderationQueue() {
  const { rows } = await pool.query(
    `select j.*, u."FullName" as "postedBy" from "Alumni"."JobPostings" j
       join "Common"."Users" u on u."UserId" = j."PostedByUserId"
      where j."Status" = 'Pending' order by j."CreatedAt"`);
  return rows;
}

export async function moderateJob({ staffUserId, jobId, decision }) {
  const to = { approve: 'Approved', reject: 'Rejected' }[decision];
  if (!to) throw httpError(400, 'decision must be approve or reject');

  const client = await pool.connect();
  try {
    await client.query('begin');
    const { rows: [j] } = await client.query(
      `select "PostedByUserId", "Status" from "Alumni"."JobPostings" where "JobPostingId" = $1 for update`, [jobId]);
    if (!j) throw httpError(404, 'Job not found');
    if (j.PostedByUserId === staffUserId) throw httpError(403, 'You cannot moderate your own post');
    if (j.Status !== 'Pending') throw httpError(409, `Job is already ${j.Status}`);

    const { rows: [r] } = await client.query(
      `update "Alumni"."JobPostings" set "Status" = $2, "ApprovedBy" = $3
        where "JobPostingId" = $1 returning "JobPostingId", "Status"`, [jobId, to, staffUserId]);
    await audit(client, { action: `Job${to}`, entityType: 'JobPosting', entityId: jobId });
    await client.query('commit');
    return r;
  } catch (e) {
    await client.query('rollback'); throw e;
  } finally { client.release(); }
}