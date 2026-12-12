import pool from '../../config/db.js';
import { requestContext } from '../../shared/context.js';
import { httpError } from '../../shared/errors.js';

export async function audit(db, { action, entityType, entityId, summary = null, diff = null, actorType }) {
  const store = requestContext.getStore();
  const actorUserId = store?.actorUserId ?? null;
  await db.query(
    `insert into "Audit"."AuditLog"
       ("ActorUserId","ActorType","Action","EntityType","EntityId","Summary","Diff","RequestId")
     values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [actorUserId, actorType ?? (actorUserId ? 'User' : 'System'), action, entityType, String(entityId),
     summary, diff, store?.requestId ?? null]);
}

export async function searchAudit({ entityType, entityId, actorUserId, limit }) {
  const where = [];
  const vals = [];
  if (entityType) { vals.push(entityType); where.push(`a."EntityType" = $${vals.length}`); }
  if (entityId) { vals.push(String(entityId)); where.push(`a."EntityId" = $${vals.length}`); }
  if (actorUserId !== undefined) {
    if (!Number.isInteger(Number(actorUserId))) throw httpError(400, 'actorUserId must be a number');
    vals.push(Number(actorUserId)); where.push(`a."ActorUserId" = $${vals.length}`);
  }
  const n = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const { rows } = await pool.query(
    `select a.*, u."FullName" as "actorName"
       from "Audit"."AuditLog" a left join "Common"."Users" u on u."UserId" = a."ActorUserId"
      ${where.length ? 'where ' + where.join(' and ') : ''}
      order by a."AuditLogId" desc limit ${n}`, vals);
  return rows;
}