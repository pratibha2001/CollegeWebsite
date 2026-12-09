import crypto from 'node:crypto';
import pool from '../../config/db.js';
import { httpError } from '../../shared/errors.js';

const isDate = (v) => typeof v === 'string' && !Number.isNaN(Date.parse(v));

export async function createEvent(staffUserId, b = {}) {
  if (!b.title?.trim() || b.title.length > 200) throw httpError(400, 'title is required (max 200)');
  if (!b.eventType?.trim() || b.eventType.length > 20) throw httpError(400, 'eventType is required, e.g. Reunion or Webinar');
  if (!isDate(b.startsAt) || !isDate(b.endsAt)) throw httpError(400, 'startsAt and endsAt must be dates like 2026-12-20T17:00:00+05:30');
  if (new Date(b.startsAt) <= new Date()) throw httpError(400, 'startsAt must be in the future');
  if (new Date(b.endsAt) <= new Date(b.startsAt)) throw httpError(400, 'endsAt must be after startsAt');
  if (!b.venue && !b.onlineUrl) throw httpError(400, 'venue or onlineUrl is required');
  if (b.onlineUrl && !/^https:\/\/\S+$/.test(b.onlineUrl)) throw httpError(400, 'onlineUrl must start with https://');
  if (b.capacity !== undefined && !(Number.isInteger(b.capacity) && b.capacity > 0)) throw httpError(400, 'capacity must be a positive whole number');
  const fee = b.feeRupees ?? 0;
  if (typeof fee !== 'number' || fee < 0) throw httpError(400, 'feeRupees must be 0 or more');

  const { rows: [e] } = await pool.query(
    `insert into "Alumni"."Events" ("Title","EventType","StartsAt","EndsAt","Venue","OnlineUrl","Capacity","FeePaise","CreatedBy")
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     returning "EventId", "Title", "StartsAt", "Capacity"`,
    [b.title.trim(), b.eventType.trim(), b.startsAt, b.endsAt, b.venue ?? null, b.onlineUrl ?? null,
     b.capacity ?? null, Math.round(fee * 100), staffUserId]);
  return e;
}

export async function listUpcoming() {
  const { rows } = await pool.query(
    `select e."EventId", e."Title", e."EventType", e."StartsAt", e."EndsAt", e."Venue", e."OnlineUrl",
            (e."FeePaise" / 100.0)::float as "feeRupees", e."Capacity",
            count(r."EventRegistrationId") filter (where r."Status" in (('Registered', 'CheckedIn', 'PendingPayment')))::int as taken
       from "Alumni"."Events" e
       left join "Alumni"."EventRegistrations" r on r."EventId" = e."EventId"
      where not e."IsCancelled" and e."StartsAt" > now()
      group by e."EventId" order by e."StartsAt"`);
  return rows.map(({ taken, ...e }) => ({ ...e, seatsLeft: e.Capacity === null ? null : Math.max(e.Capacity - taken, 0) }));
}



export async function myRegistrations(userId) {
  const { rows } = await pool.query(
    `select r."EventRegistrationId", r."RegistrationNo", r."Status", r."WaitlistPosition",
            case when r."Status" in ('Registered', 'CheckedIn') then r."TicketCode" end as "TicketCode",
            e."Title", e."StartsAt", e."Venue", e."OnlineUrl"
       from "Alumni"."EventRegistrations" r
       join "Alumni"."Events" e on e."EventId" = r."EventId"
      where r."UserId" = $1 order by e."StartsAt"`, [userId]);
  return rows;
}

const HOLD = '45 minutes'; // how long an unpaid seat is held

export async function registerForEvent(userId, eventId, { email } = {}) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const { rows: [e] } = await client.query(
      `select "Capacity", "FeePaise", "IsCancelled",
              (coalesce("RegistrationOpensAt", '-infinity') <= now()
               and coalesce("RegistrationClosesAt", "StartsAt") > now()) as "isOpen"
         from "Alumni"."Events" where "EventId" = $1 for update`, [eventId]);
    if (!e || e.IsCancelled) throw httpError(404, 'Event not found');
    if (!e.isOpen) throw httpError(409, 'Registration is closed');

    // release seats held by people who never paid
    await client.query(
      `update "Alumni"."EventRegistrations" set "Status" = 'Cancelled'
        where "EventId" = $1 and "Status" = 'PendingPayment' and "CreatedAt" < now() - $2::interval`,
      [eventId, HOLD]);

    const { rows: [u] } = await client.query(
      `select "FullName", "Email" from "Common"."Users" where "UserId" = $1`, [userId]);
    const mail = String(u.Email ?? email ?? '').trim().toLowerCase();
    if (mail.length > 150 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail))
      throw httpError(400, 'A valid email is required. Your account has none, so send "email" in the body');

    const { rows: [{ taken }] } = await client.query(
      `select count(*)::int as taken from "Alumni"."EventRegistrations"
        where "EventId" = $1 and "Status" in ('Registered', 'CheckedIn', 'PendingPayment')`, [eventId]);
    const paid = Number(e.FeePaise) > 0;
    const status = e.Capacity !== null && taken >= e.Capacity ? 'Waitlisted' : paid ? 'PendingPayment' : 'Registered';

    const { rows: [{ id }] } = await client.query(
      `select nextval(pg_get_serial_sequence('"Alumni"."EventRegistrations"', 'EventRegistrationId'))::int as id`);
    const { rows: [r] } = await client.query(
      `insert into "Alumni"."EventRegistrations"
         ("EventRegistrationId","RegistrationNo","EventId","UserId","FullName","Email","TicketCode","Status","WaitlistPosition")
       values ($1, $2, $3, $4, $5, $6, $7, $8::varchar,
               case when $8::varchar = 'Waitlisted' then
                 (select coalesce(max("WaitlistPosition"), 0) + 1 from "Alumni"."EventRegistrations"
                   where "EventId" = $3 and "Status" = 'Waitlisted') end)
       returning "EventRegistrationId", "RegistrationNo", "Status", "WaitlistPosition", "TicketCode"`,
      [id, `EV${new Date().getFullYear()}${String(id).padStart(6, '0')}`, eventId, userId, u.FullName, mail,
       crypto.randomBytes(6).toString('hex').toUpperCase(), status]);
    await client.query('commit');
    return { ...r, TicketCode: r.Status === 'Registered' ? r.TicketCode : null,
             ...(r.Status === 'PendingPayment' && { feeRupees: Number(e.FeePaise) / 100, payWithin: HOLD }) };
  } catch (err) {
    await client.query('rollback');
    if (err.code === '23505') throw httpError(409, 'You are already registered for this event');
    throw err;
  } finally { client.release(); }
}

export async function cancelRegistration(userId, registrationId) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const { rows: [r] } = await client.query(
      `select "EventId", "UserId" from "Alumni"."EventRegistrations" where "EventRegistrationId" = $1`, [registrationId]);
    if (!r || r.UserId !== userId) throw httpError(404, 'Registration not found');

    const { rows: [ev] } = await client.query(
      `select "FeePaise" from "Alumni"."Events" where "EventId" = $1 for update`, [r.EventId]);
    const { rows: [cur] } = await client.query(
      `select "Status" from "Alumni"."EventRegistrations" where "EventRegistrationId" = $1 for update`, [registrationId]);
    if (!['Registered', 'Waitlisted', 'PendingPayment'].includes(cur.Status))
      throw httpError(409, `Cannot cancel a ${cur.Status} registration`);

    await client.query(
      `update "Alumni"."EventRegistrations" set "Status" = 'Cancelled', "WaitlistPosition" = null
        where "EventRegistrationId" = $1`, [registrationId]);

    let promoted = null;
    if (cur.Status !== 'Waitlisted') {
      const next = Number(ev.FeePaise) > 0 ? 'PendingPayment' : 'Registered';
      // for a paid event the promoted person gets a fresh 45-minute window to pay.
      // CreatedAt doubles as the hold start; a real build would add a "HoldExpiresAt" column.
      const { rows: [p] } = await client.query(
        `update "Alumni"."EventRegistrations"
            set "Status" = $2::varchar, "WaitlistPosition" = null,
                "CreatedAt" = case when $2::varchar = 'PendingPayment' then now() else "CreatedAt" end
          where "EventRegistrationId" = (
            select "EventRegistrationId" from "Alumni"."EventRegistrations"
             where "EventId" = $1 and "Status" = 'Waitlisted' order by "WaitlistPosition" limit 1)
          returning "RegistrationNo"`, [r.EventId, next]);
      promoted = p?.RegistrationNo ?? null;
    }
    await client.query('commit');
    return { cancelled: true, promoted };
  } catch (err) {
    await client.query('rollback'); throw err;
  } finally { client.release(); }
}

// Payments asks this before creating an order
export async function getEventFee(db, { userId, registrationId }) {
  const { rows: [r] } = await db.query(
    `select r."Status", e."FeePaise", r."CreatedAt" + $3::interval as "holdExpiresAt",
            (r."CreatedAt" + $3::interval > now()) as "holdActive"
       from "Alumni"."EventRegistrations" r join "Alumni"."Events" e on e."EventId" = r."EventId"
      where r."EventRegistrationId" = $1 and r."UserId" = $2`, [registrationId, userId, HOLD]);
  if (!r) throw httpError(404, 'Registration not found');
  if (r.Status !== 'PendingPayment') throw httpError(409, `Nothing to pay (registration is ${r.Status})`);
  if (!r.holdActive) throw httpError(409, 'Your seat hold has expired. Register again');
  return { feePaise: Number(r.FeePaise), holdExpiresAt: r.holdExpiresAt };
}

// Payments calls this from the webhook, inside its transaction
export async function confirmEventPayment(db, registrationId, paymentOrderId) {
  const { rowCount } = await db.query(
    `update "Alumni"."EventRegistrations" set "Status" = 'Registered', "PaymentOrderId" = $2
      where "EventRegistrationId" = $1 and "Status" = 'PendingPayment'`, [registrationId, paymentOrderId]);
  return rowCount === 1;
}

export async function checkIn(eventId, ticketCode) {
  const code = String(ticketCode ?? '').trim().toUpperCase();
  if (!/^[0-9A-F]{12}$/.test(code)) throw httpError(400, 'ticketCode must be 12 characters (0-9, A-F)');
  const { rows: [ok] } = await pool.query(
    `update "Alumni"."EventRegistrations" r set "Status" = 'CheckedIn', "CheckedInAt" = now()
       from "Alumni"."Events" e
      where e."EventId" = r."EventId" and r."EventId" = $1 and r."TicketCode" = $2
        and r."Status" = 'Registered' and e."EndsAt" > now()
      returning r."FullName", r."RegistrationNo", r."CheckedInAt"`, [eventId, code]);
  if (ok) return ok;

  const { rows: [x] } = await pool.query(
    `select "Status", "CheckedInAt" from "Alumni"."EventRegistrations"
      where "EventId" = $1 and "TicketCode" = $2`, [eventId, code]);
  if (!x) throw httpError(404, 'No ticket with this code for this event');
  if (x.Status === 'CheckedIn') throw httpError(409, `Already checked in at ${x.CheckedInAt.toISOString()}`);
  throw httpError(409, x.Status === 'Registered' ? 'Event has ended' : `Ticket is ${x.Status}`);
}