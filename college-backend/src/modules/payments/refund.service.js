import crypto from 'node:crypto';
import pool from '../../config/db.js';
import { httpError } from '../../shared/errors.js';
import { audit } from '../common/audit.service.js';

const REASONS = ['Duplicate', 'ApplicantRequest', 'ProgrammeCancelled', 'Error', 'Other'];

export async function requestRefund({ staffUserId, orderNo, amountRupees, reasonCode, note }) {
  if (!REASONS.includes(reasonCode)) throw httpError(400, `reasonCode must be one of ${REASONS.join(', ')}`);
  const client = await pool.connect();
  try {
    await client.query('begin');
    const { rows: [order] } = await client.query(
      `select "PaymentOrderId", "Status", "AmountPaise"::float as "AmountPaise"
       from "Payments"."PaymentOrders" where "OrderNo" = $1 for update`,
      [orderNo]
    );
    if (!order) throw httpError(404, 'Order not found');
    if (!['Paid', 'PartiallyRefunded'].includes(order.Status)) throw httpError(409, `Order is ${order.Status}`);

    const { rows: [att] } = await client.query(
      `select "PaymentAttemptId" from "Payments"."PaymentAttempts"
       where "PaymentOrderId" = $1 and "Status" = 'Captured' order by "PaymentAttemptId" limit 1`,
      [order.PaymentOrderId]
    );
    if (!att) throw httpError(409, 'No captured payment on this order');

    // money already promised back (requested, approved or completed)
    const { rows: [used] } = await client.query(
      `select coalesce(sum("AmountPaise"), 0)::float as paise from "Payments"."Refunds"
       where "PaymentOrderId" = $1 and "Status" not in ('Rejected', 'Failed')`,
      [order.PaymentOrderId]
    );
    const left = order.AmountPaise - used.paise;
    const amountPaise = amountRupees == null ? left : Math.round(Number(amountRupees) * 100);
    if (!(amountPaise > 0) || amountPaise > left) throw httpError(400, `You can refund up to ₹${left / 100}`);

    const { rows: [{ id }] } = await client.query(
      `select nextval(pg_get_serial_sequence('"Payments"."Refunds"', 'RefundId'))::int as id`
    );
    const refundNo = `RF${new Date().getFullYear()}${String(id).padStart(6, '0')}`;
    await client.query(
      `insert into "Payments"."Refunds"
         ("RefundId", "RefundNo", "PaymentOrderId", "PaymentAttemptId", "AmountPaise", "ReasonCode", "ReasonNote", "RequestedBy")
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [id, refundNo, order.PaymentOrderId, att.PaymentAttemptId, amountPaise, reasonCode, note?.slice(0, 300) ?? null, staffUserId]
    );
    await audit(client, {
      action: 'RefundRequested', entityType: 'Refund', entityId: id,
      diff: { orderNo, amountPaise, reasonCode },
    });
    await client.query('commit');
    return { refundId: id, refundNo, amountRupees: amountPaise / 100, status: 'Requested' };
  } catch (err) {
    await client.query('rollback');
    throw err;
  } finally {
    client.release();
  }
}

export async function decideRefund({ staffUserId, refundId, decision }) {
  if (!['approve', 'reject'].includes(decision)) throw httpError(400, 'decision must be approve or reject');
  const client = await pool.connect();
  try {
    await client.query('begin');
    const { rows: [rf] } = await client.query(
      `select r."RefundNo", r."Status", r."RequestedBy", r."AmountPaise"::float as "AmountPaise",
              o."PaymentOrderId", o."AmountPaise"::float as "OrderPaise", o."Purpose", o."ReferenceId", o."PayerUserId"
       from "Payments"."Refunds" r join "Payments"."PaymentOrders" o using ("PaymentOrderId")
       where r."RefundId" = $1
       for update of r, o`,
      [refundId]
    );
    if (!rf) throw httpError(404, 'Refund not found');
    if (rf.Status !== 'Requested') throw httpError(409, `Refund is already ${rf.Status}`);
    if (rf.RequestedBy === staffUserId) throw httpError(403, 'Someone else must approve your refund request');

    if (decision === 'reject') {
      await client.query(
        `update "Payments"."Refunds" set "Status" = 'Rejected', "ApprovedBy" = $2 where "RefundId" = $1`,
        [refundId, staffUserId]
      );
      await audit(client, { action: 'RefundRejected', entityType: 'Refund', entityId: refundId });
      await client.query('commit');
      return { refundNo: rf.RefundNo, status: 'Rejected' };
    }

    // fake gateway: a real one would answer later by webhook
    const providerRefundId = `fakerf_${crypto.randomUUID()}`;
    await client.query(
      `update "Payments"."Refunds"
       set "Status" = 'Completed', "ApprovedBy" = $2, "ProviderRefundId" = $3, "CompletedAt" = now()
       where "RefundId" = $1`,
      [refundId, staffUserId, providerRefundId]
    );

    const { rows: [done] } = await client.query(
      `select sum("AmountPaise")::float as paise from "Payments"."Refunds"
       where "PaymentOrderId" = $1 and "Status" = 'Completed'`,
      [rf.PaymentOrderId]
    );
    const fully = done.paise >= rf.OrderPaise;
    await client.query(
      `update "Payments"."PaymentOrders"
       set "Status" = $2, "UpdatedAt" = now(), "RowVersion" = "RowVersion" + 1
       where "PaymentOrderId" = $1`,
      [rf.PaymentOrderId, fully ? 'Refunded' : 'PartiallyRefunded']
    );

    // other modules (fee status, event seat, 80G receipt) react to this later
    await client.query(
      `insert into "Common"."OutboxEvents" ("AggregateType", "AggregateId", "EventType", "Payload")
       values ('PaymentOrder', $1, 'PaymentRefunded', $2)`,
      [String(rf.PaymentOrderId), { paymentOrderId: rf.PaymentOrderId, purpose: rf.Purpose, referenceId: rf.ReferenceId,
                                    payerUserId: rf.PayerUserId, amountPaise: rf.AmountPaise, fullyRefunded: fully }]
    );
    await audit(client, {
      action: 'RefundCompleted', entityType: 'Refund', entityId: refundId,
      diff: { amountPaise: rf.AmountPaise, fullyRefunded: fully },
    });
    await client.query('commit');
    return { refundNo: rf.RefundNo, status: 'Completed', orderStatus: fully ? 'Refunded' : 'PartiallyRefunded' };
  } catch (err) {
    await client.query('rollback');
    throw err;
  } finally {
    client.release();
  }
}

export async function listRefunds({ status }) {
  const { rows } = await pool.query(
    `select r."RefundId", r."RefundNo", o."OrderNo", o."Purpose", r."AmountPaise"::float / 100 as "AmountRupees",
            r."ReasonCode", r."ReasonNote", r."Status", r."RequestedBy", r."CreatedAt"
     from "Payments"."Refunds" r join "Payments"."PaymentOrders" o using ("PaymentOrderId")
     where ($1::varchar is null or r."Status" = $1)
     order by r."RefundId" desc limit 100`,
    [status ?? null]
  );
  return rows;
}