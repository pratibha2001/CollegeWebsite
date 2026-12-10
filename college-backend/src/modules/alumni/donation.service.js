import pool from '../../config/db.js';
import { httpError } from '../../shared/errors.js';

const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

export async function createCampaign(b = {}) {
  if (!/^[A-Z0-9_-]{3,30}$/.test(b.campaignCode ?? '')) throw httpError(400, 'campaignCode: 3-30 capital letters, digits, - or _');
  if (!b.title?.trim() || b.title.length > 200) throw httpError(400, 'title is required (max 200)');
  if (b.targetRupees !== undefined && !(Number.isInteger(b.targetRupees) && b.targetRupees > 0))
    throw httpError(400, 'targetRupees must be a positive whole number');
  if (!isDay(b.startsOn) || (b.endsOn !== undefined && !isDay(b.endsOn))) throw httpError(400, 'startsOn/endsOn must be YYYY-MM-DD');
  if (b.endsOn && b.endsOn < b.startsOn) throw httpError(400, 'endsOn must be on or after startsOn');
  try {
    const { rows: [c] } = await pool.query(
      `insert into "Alumni"."DonationCampaigns"
         ("CampaignCode","Title","Description","TargetPaise","StartsOn","EndsOn","Is80GEligible")
       values ($1, $2, $3, $4, $5, $6, $7) returning "DonationCampaignId", "CampaignCode", "Title"`,
      [b.campaignCode, b.title.trim(), b.description ?? null,
       b.targetRupees ? b.targetRupees * 100 : null, b.startsOn, b.endsOn ?? null, b.is80GEligible === true]);
    return c;
  } catch (e) {
    if (e.code === '23505') throw httpError(409, 'campaignCode already exists');
    throw e;
  }
}

export async function listCampaigns() {
  const { rows } = await pool.query(
    `select c."DonationCampaignId", c."CampaignCode", c."Title", c."Description", c."StartsOn", c."EndsOn",
            c."Is80GEligible", (c."TargetPaise" / 100.0)::float as "targetRupees",
            (coalesce(sum(d."AmountPaise"), 0) / 100.0)::float as "raisedRupees",
            count(d."DonationId")::int as donors
       from "Alumni"."DonationCampaigns" c
       left join "Alumni"."Donations" d on d."DonationCampaignId" = c."DonationCampaignId"
      where c."IsActive" and c."StartsOn" <= current_date and (c."EndsOn" is null or c."EndsOn" >= current_date)
      group by c."DonationCampaignId" order by c."StartsOn" desc`);
  return rows;
}

// public wall: names only (or "Anonymous"), never amounts
export async function donorWall(campaignId) {
  const { rows } = await pool.query(
    `select case when "IsAnonymous" then 'Anonymous' else "DonorName" end as name,
            "Message" as message, "CreatedAt" as "donatedAt"
       from "Alumni"."Donations" where "DonationCampaignId" = $1
      order by "CreatedAt" desc limit 50`, [campaignId]);
  return rows;
}

export async function myDonations(userId) {
  const { rows } = await pool.query(
    `select d."DonationId", c."Title", (d."AmountPaise" / 100.0)::float as "amountRupees",
            d."IsAnonymous", d."Receipt80GNo", d."CreatedAt"
       from "Alumni"."Donations" d
       join "Alumni"."DonationCampaigns" c on c."DonationCampaignId" = d."DonationCampaignId"
      where d."DonorUserId" = $1 order by d."CreatedAt" desc`, [userId]);
  return rows;
}

// Payments asks this before creating an order
export async function getCampaignForDonation(db, campaignId) {
  const { rows: [c] } = await db.query(
    `select "DonationCampaignId" from "Alumni"."DonationCampaigns"
      where "DonationCampaignId" = $1 and "IsActive"
        and "StartsOn" <= current_date and ("EndsOn" is null or "EndsOn" >= current_date)`, [campaignId]);
  if (!c) throw httpError(404, 'Campaign not found or not open for donations');
  return c;
}

// Payments calls this from the webhook, inside its transaction
export async function recordDonation(db, { paymentOrderId, campaignId, donorUserId, amountPaise, notes = {} }) {
  const { rows: [c] } = await db.query(
    `select "Is80GEligible" from "Alumni"."DonationCampaigns" where "DonationCampaignId" = $1`, [campaignId]);
  const { rows: [u] } = await db.query(`select "FullName" from "Common"."Users" where "UserId" = $1`, [donorUserId]);
  const { rows: [{ id }] } = await db.query(
    `select nextval(pg_get_serial_sequence('"Alumni"."Donations"', 'DonationId'))::int as id`);

  // Indian financial year runs April to March, e.g. 2026-27
  const now = new Date();
  const y = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  const receipt = c?.Is80GEligible
    ? `80G-${y}-${String((y + 1) % 100).padStart(2, '0')}-${String(id).padStart(6, '0')}` : null;

  await db.query(
    `insert into "Alumni"."Donations"
       ("DonationId","DonationCampaignId","DonorUserId","PaymentOrderId","AmountPaise",
        "IsAnonymous","DonorName","Receipt80GNo","Message")
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     on conflict ("PaymentOrderId") do nothing`,
    [id, campaignId, donorUserId, paymentOrderId, amountPaise,
     notes.isAnonymous === true, u?.FullName ?? null, receipt, notes.message ?? null]);
  return receipt;
}