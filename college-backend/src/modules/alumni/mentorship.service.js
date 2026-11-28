import pool from '../../config/db.js';
import { httpError } from '../../shared/errors.js';
import { toCard } from './alumni.service.js';

const MAX_OPEN = 3;
const MOVES = {
  accept:   { by: 'mentor', from: ['Requested'], to: 'Accepted' },
  decline:  { by: 'mentor', from: ['Requested'], to: 'Declined' },
  complete: { by: 'mentor', from: ['Accepted'], to: 'Completed' },
  withdraw: { by: 'mentee', from: ['Requested', 'Accepted'], to: 'Withdrawn' },
};

export async function listMentors() {
  const { rows } = await pool.query(
    `select a.*, u."FullName", pr."ProgrammeName"
       from "Alumni"."AlumniProfiles" a
       join "Common"."Users" u on u."UserId" = a."UserId"
       join "Academics"."Programmes" pr on pr."ProgrammeId" = a."ProgrammeId"
      where a."VerificationStatus" = 'Verified' and a."MentorshipOptIn"
      order by u."FullName"`);
  return rows.map((r) => ({ ...toCard(r), mentorshipAreas: r.MentorshipAreas ?? [] }));
}

export async function requestMentorship(menteeUserId, { alumniProfileId, topic, message }) {
  if (!Number.isInteger(alumniProfileId)) throw httpError(400, 'alumniProfileId is required');
  if (!topic?.trim() || topic.length > 100) throw httpError(400, 'topic is required (max 100 characters)');
  if (message && message.length > 500) throw httpError(400, 'message can be at most 500 characters');

  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query(`select 1 from "Common"."Users" where "UserId" = $1 for update`, [menteeUserId]);

    const { rows: [mentor] } = await client.query(
      `select "UserId" from "Alumni"."AlumniProfiles"
        where "AlumniProfileId" = $1 and "VerificationStatus" = 'Verified' and "MentorshipOptIn"`,
      [alumniProfileId]);
    if (!mentor) throw httpError(404, 'This alumnus is not open to mentoring');
    if (mentor.UserId === menteeUserId) throw httpError(400, 'You cannot mentor yourself');

    const { rows: [{ samePair, total }] } = await client.query(
      `select count(*) filter (where "MentorUserId" = $2)::int as "samePair", count(*)::int as total
         from "Alumni"."MentorshipRequests"
        where "MenteeUserId" = $1 and "Status" in ('Requested', 'Accepted')`, [menteeUserId, mentor.UserId]);
    if (samePair) throw httpError(409, 'You already have an open request with this mentor');
    if (total >= MAX_OPEN) throw httpError(409, `You can have at most ${MAX_OPEN} open requests`);

    const { rows: [r] } = await client.query(
      `insert into "Alumni"."MentorshipRequests" ("MenteeUserId","MentorUserId","Topic","Message")
       values ($1, $2, $3, $4) returning "MentorshipRequestId", "Status", "CreatedAt"`,
      [menteeUserId, mentor.UserId, topic.trim(), message?.trim() || null]);
    await client.query('commit');
    return r;
  } catch (e) {
    await client.query('rollback'); throw e;
  } finally { client.release(); }
}

export async function listMyMentorship(userId, as) {
  if (!['mentor', 'mentee'].includes(as)) throw httpError(400, 'as must be mentor or mentee');
  const mine = as === 'mentor' ? 'MentorUserId' : 'MenteeUserId';
  const other = as === 'mentor' ? 'MenteeUserId' : 'MentorUserId';
  const { rows } = await pool.query(
    `select m."MentorshipRequestId", m."Topic", m."Message", m."Status", m."CreatedAt", m."RespondedAt",
            u."FullName" as "otherPerson",
            case when m."Status" = 'Accepted' then coalesce(u."Email", u."Mobile") end as contact
       from "Alumni"."MentorshipRequests" m
       join "Common"."Users" u on u."UserId" = m."${other}"
      where m."${mine}" = $1
      order by m."CreatedAt" desc`, [userId]);
  return rows;
}

export async function actOnMentorship(userId, requestId, action) {
  const move = MOVES[action];
  if (!move) throw httpError(400, `action must be one of ${Object.keys(MOVES).join(', ')}`);

  const client = await pool.connect();
  try {
    await client.query('begin');
    const { rows: [m] } = await client.query(
      `select "MentorUserId", "MenteeUserId", "Status" from "Alumni"."MentorshipRequests"
        where "MentorshipRequestId" = $1 for update`, [requestId]);
    const actor = move.by === 'mentor' ? m?.MentorUserId : m?.MenteeUserId;
    if (!m || actor !== userId) throw httpError(404, 'Request not found');
    if (!move.from.includes(m.Status)) throw httpError(409, `Cannot ${action} a ${m.Status} request`);

    const { rows: [r] } = await client.query(
      `update "Alumni"."MentorshipRequests"
          set "Status" = $2,
              "RespondedAt" = case when $2::varchar in ('Accepted', 'Declined') then now() else "RespondedAt" end
        where "MentorshipRequestId" = $1
        returning "MentorshipRequestId", "Status", "RespondedAt"`, [requestId, move.to]);
    await client.query('commit');
    return r;
  } catch (e) {
    await client.query('rollback'); throw e;
  } finally { client.release(); }
}