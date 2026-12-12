import crypto from 'node:crypto';
import pool from '../../config/db.js';
import { getApplicationFee, markApplicationFeePaid } from '../admission/application.service.js';
import { PROVIDER, createProviderOrder, verifySignature } from './fake.gateway.js';
import { getSemesterFee } from '../student/fee.service.js';
import { getEventFee, confirmEventPayment } from '../alumni/event.service.js';
import { getCampaignForDonation, recordDonation } from '../alumni/donation.service.js';
import { audit } from '../common/audit.service.js';

const httpError = (status, message) => Object.assign(new Error(message), { status });

const toOrder = (r) => ({
  orderNo: r.OrderNo,
  providerOrderId: r.ProviderOrderId,
  amountRupees: Number(r.AmountPaise) / 100,
  expiresAt: r.ExpiresAt,
});

export async function createApplicationFeeOrder({ userId, applicationId }) {
  const fee = await getApplicationFee(pool, { userId, applicationId });
  if (fee.status === 'Draft') throw httpError(409, 'Submit the application before paying');
  if (fee.feeStatus !== 'Pending') throw httpError(409, `No fee due (fee status: ${fee.feeStatus})`);

  // reuse an open order, so a double click doesn't create two
  const open = await pool.query(
    `select "OrderNo", "ProviderOrderId", "AmountPaise", "ExpiresAt" from "Payments"."PaymentOrders"
     where "PayerUserId" = $1 and "Purpose" = 'ApplicationFee' and "ReferenceId" = $2
       and "Status" in ('Created', 'Pending') and "ExpiresAt" > now()
     order by "CreatedAt" desc limit 1`,
    [userId, applicationId]
  );
  if (open.rows[0]) return toOrder(open.rows[0]);

  const orderNo = 'ORD' + Date.now() + crypto.randomInt(100, 1000);
  const { providerOrderId } = createProviderOrder();
  const { rows } = await pool.query(
    `insert into "Payments"."PaymentOrders"
       ("OrderNo", "PayerUserId", "Purpose", "ReferenceType", "ReferenceId", "AmountPaise",
        "Provider", "ProviderOrderId", "IdempotencyKey", "ExpiresAt", "Status")
     values ($1, $2, 'ApplicationFee', 'Application', $3, $4, $5, $6, $1, now() + interval '30 minutes', 'Pending')
     returning "OrderNo", "ProviderOrderId", "AmountPaise", "ExpiresAt"`,
    [orderNo, userId, applicationId, fee.feePaise, PROVIDER, providerOrderId]
  );
  return toOrder(rows[0]);
}

export async function handleWebhook({ rawBody, signature, event }) {
  const valid = verifySignature(rawBody, signature);
  const client = await pool.connect();
  try {
    await client.query('begin');

    // store every event; the unique EventId makes a repeated delivery a no-op
    const saved = await client.query(
      `insert into "Payments"."PaymentWebhookEvents"
         ("Provider", "EventId", "EventType", "SignatureValid", "Payload", "Status")
       values ($1, $2, $3, $4, $5, $6)
       on conflict ("Provider", "EventId") do nothing
       returning "PaymentWebhookEventId"`,
      [PROVIDER, String(event?.id ?? `missing-${crypto.randomUUID()}`), String(event?.type ?? 'unknown'),
       valid, event ?? {}, valid ? 'Received' : 'Ignored']
    );
    if (!valid) {
      await client.query('commit');
      return { ok: false };
    }
    if (saved.rows.length === 0) {
      await client.query('rollback');
      return { ok: true, outcome: 'Duplicate' };
    }
    const eventRowId = saved.rows[0].PaymentWebhookEventId;

    let outcome = 'Processed';
    let error = null;
    if (event.type !== 'payment.captured') {
      outcome = 'Ignored';
    } else {
      const p = event.data ?? {};
      const found = await client.query(
        `select "PaymentOrderId", "Status", "AmountPaise", "Purpose", "ReferenceId", "PayerUserId", "Notes"
         from "Payments"."PaymentOrders" where "Provider" = $1 and "ProviderOrderId" = $2
         for update`,
        [PROVIDER, p.providerOrderId]
      );
      const order = found.rows[0];
      if (!order) { outcome = 'Failed'; error = 'Unknown order'; }
      else if (Number(order.AmountPaise) !== Number(p.amountPaise)) { outcome = 'Failed'; error = 'Amount mismatch'; }
      else if (order.Status === 'Paid') { outcome = 'Ignored'; error = 'Already paid'; }
      else {
        await client.query(
          `insert into "Payments"."PaymentAttempts"
             ("PaymentOrderId", "ProviderPaymentId", "Method", "Status", "AmountPaise", "RawResponse", "CapturedAt")
           values ($1, $2, $3, 'Captured', $4, $5, now())
           on conflict ("ProviderPaymentId") do nothing`,
          [order.PaymentOrderId, p.providerPaymentId, p.method ?? null, p.amountPaise, event]
        );
        await client.query(
          `update "Payments"."PaymentOrders"
           set "Status" = 'Paid', "PaidAt" = now(),
               "ReceiptNo" = 'RCPT' || lpad("PaymentOrderId"::text, 8, '0'),
               "UpdatedAt" = now(), "RowVersion" = "RowVersion" + 1
           where "PaymentOrderId" = $1`,
          [order.PaymentOrderId]
        );
        await audit(client, {
          action: 'PaymentCaptured', entityType: 'PaymentOrder', entityId: order.PaymentOrderId,
          actorType: 'ApiClient', diff: { purpose: order.Purpose, amountPaise: Number(order.AmountPaise) },
        });
        if (order.Purpose === 'ApplicationFee') await markApplicationFeePaid(client, order.ReferenceId);
        if (order.Purpose === 'EventFee') {
          const held = await confirmEventPayment(client, order.ReferenceId, order.PaymentOrderId);
          if (!held) error = 'Registration no longer held, refund needed';
        }
        if (order.Purpose === 'Donation') {
          await recordDonation(client, {
            paymentOrderId: order.PaymentOrderId, campaignId: order.ReferenceId,
            donorUserId: order.PayerUserId, amountPaise: Number(order.AmountPaise), notes: order.Notes,
          });
        }
      }
    }

    await client.query(
      `update "Payments"."PaymentWebhookEvents"
       set "Status" = $2, "Error" = $3, "ProcessedAt" = now()
       where "PaymentWebhookEventId" = $1`,
      [eventRowId, outcome, error]
    );
    await client.query('commit');
    return { ok: true, outcome, error };
  } catch (err) {
    await client.query('rollback');
    throw err;
  } finally {
    client.release();
  }
}


export async function getSemesterFeeStatus({ userId, semesterId }) {
  const fee = await getSemesterFee(pool, { userId, semesterId });
  const { rows: [paid] } = await pool.query(
    `select "ReceiptNo", "PaidAt" from "Payments"."PaymentOrders"
      where "PayerUserId" = $1 and "Purpose" = 'TuitionFee' and "ReferenceId" = $2 and "Status" = 'Paid'`,
    [userId, semesterId]);
  return { ...fee, totalRupees: fee.totalPaise / 100,
           status: paid ? 'Paid' : 'Due', receiptNo: paid?.ReceiptNo ?? null, paidAt: paid?.PaidAt ?? null };
}

export async function createSemesterFeeOrder({ userId, semesterId }) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    // lock the payer so a double click can't create two orders
    await client.query(`select 1 from "Common"."Users" where "UserId" = $1 for update`, [userId]);

    const fee = await getSemesterFeeStatus({ userId, semesterId });
    if (fee.status === 'Paid') throw httpError(409, `Already paid (receipt ${fee.receiptNo})`);

    const { rows: [open] } = await client.query(
      `select "OrderNo", "ProviderOrderId", "AmountPaise", "ExpiresAt" from "Payments"."PaymentOrders"
        where "PayerUserId" = $1 and "Purpose" = 'TuitionFee' and "ReferenceId" = $2 and "AmountPaise" = $3
          and "Status" in ('Created', 'Pending') and "ExpiresAt" > now()
        order by "CreatedAt" desc limit 1`, [userId, semesterId, fee.totalPaise]);
    if (open) { await client.query('commit'); return toOrder(open); }

    const orderNo = 'ORD' + Date.now() + crypto.randomInt(100, 1000);
    const { providerOrderId } = createProviderOrder();
    const { rows: [order] } = await client.query(
      `insert into "Payments"."PaymentOrders"
         ("OrderNo","PayerUserId","Purpose","ReferenceType","ReferenceId","AmountPaise",
          "Provider","ProviderOrderId","IdempotencyKey","ExpiresAt","Status")
       values ($1, $2, 'TuitionFee', 'Semester', $3, $4, $5, $6, $1, now() + interval '30 minutes', 'Pending')
       returning "OrderNo", "ProviderOrderId", "AmountPaise", "ExpiresAt"`,
      [orderNo, userId, semesterId, fee.totalPaise, PROVIDER, providerOrderId]);
    await client.query('commit');
    return toOrder(order);
  } catch (e) {
    await client.query('rollback'); throw e;
  } finally { client.release(); }
}

export async function createEventFeeOrder({ userId, registrationId }) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query(`select 1 from "Common"."Users" where "UserId" = $1 for update`, [userId]);
    const fee = await getEventFee(client, { userId, registrationId });

    const { rows: [open] } = await client.query(
      `select "OrderNo", "ProviderOrderId", "AmountPaise", "ExpiresAt" from "Payments"."PaymentOrders"
        where "PayerUserId" = $1 and "Purpose" = 'EventFee' and "ReferenceId" = $2
          and "Status" in ('Created', 'Pending') and "ExpiresAt" > now()
        order by "CreatedAt" desc limit 1`, [userId, registrationId]);
    if (open) { await client.query('commit'); return toOrder(open); }

    const orderNo = 'ORD' + Date.now() + crypto.randomInt(100, 1000);
    const { providerOrderId } = createProviderOrder();
    // the order expires when the seat hold does, so nobody can pay for a seat that's gone
    const { rows: [order] } = await client.query(
      `insert into "Payments"."PaymentOrders"
         ("OrderNo","PayerUserId","Purpose","ReferenceType","ReferenceId","AmountPaise",
          "Provider","ProviderOrderId","IdempotencyKey","ExpiresAt","Status")
       values ($1, $2, 'EventFee', 'EventRegistration', $3, $4, $5, $6, $1, $7, 'Pending')
       returning "OrderNo", "ProviderOrderId", "AmountPaise", "ExpiresAt"`,
      [orderNo, userId, registrationId, fee.feePaise, PROVIDER, providerOrderId, fee.holdExpiresAt]);
    await client.query('commit');
    return toOrder(order);
  } catch (e) {
    await client.query('rollback'); throw e;
  } finally { client.release(); }
}

export async function createDonationOrder({ userId, campaignId, amountRupees, isAnonymous, message }) {
  if (!Number.isInteger(amountRupees) || amountRupees < 100 || amountRupees > 1000000)
    throw httpError(400, 'amountRupees must be a whole number from 100 to 1000000');
  if (message !== undefined && (typeof message !== 'string' || message.length > 500))
    throw httpError(400, 'message can be at most 500 characters');
  await getCampaignForDonation(pool, campaignId);

  const orderNo = 'ORD' + Date.now() + crypto.randomInt(100, 1000);
  const { providerOrderId } = createProviderOrder();
  const { rows: [order] } = await pool.query(
    `insert into "Payments"."PaymentOrders"
       ("OrderNo","PayerUserId","Purpose","ReferenceType","ReferenceId","AmountPaise",
        "Provider","ProviderOrderId","IdempotencyKey","ExpiresAt","Status","Notes")
     values ($1, $2, 'Donation', 'Donation', $3, $4, $5, $6, $1, now() + interval '30 minutes', 'Pending', $7)
     returning "OrderNo", "ProviderOrderId", "AmountPaise", "ExpiresAt"`,
    [orderNo, userId, campaignId, amountRupees * 100, PROVIDER, providerOrderId,
     { isAnonymous: isAnonymous === true, message: message?.trim() || null }]);
  return toOrder(order);
}

