import pool from '../../config/db.js';
import { hmac } from '../../shared/crypto.js';

const CONTACT = { Sms: 'Mobile', WhatsApp: 'Mobile', Email: 'Email', InApp: null };
const MAX_ATTEMPTS = 3;

export async function enqueue(db, { templateCode, userId, data = {}, idempotencyKey }) {
  const { rows: [u] } = await db.query(
    `select "FullName", "Email", "Mobile", "PreferredLanguage" from "Common"."Users" where "UserId" = $1`, [userId]);
  if (!u) return 0;

  // one template per channel: the user's language if we have it, otherwise English
  const { rows: templates } = await db.query(
    `select distinct on ("Channel") "TemplateId", "Channel" from "Common"."NotificationTemplates"
      where "TemplateCode" = $1 and "Status" = 'Approved' and "Language" in ($2, 'en')
      order by "Channel", ("Language" = $2) desc`, [templateCode, u.PreferredLanguage]);

  let queued = 0;
  for (const t of templates) {
    const col = CONTACT[t.Channel];
    const to = col ? u[col] : `user:${userId}`;
    if (!to) continue; // no mobile/email for this channel
    const { rowCount } = await db.query(
      `insert into "Common"."Notifications" ("TemplateId","UserId","Channel","RecipientHash","Payload","IdempotencyKey")
       values ($1, $2, $3, $4, $5, $6) on conflict ("IdempotencyKey") do nothing`,
      [t.TemplateId, userId, t.Channel, hmac(to), { ...data, name: u.FullName }, `${idempotencyKey}:${t.Channel}`]);
    queued += rowCount;
  }
  return queued;
}

const mask = (s) => (s.length > 4 ? '*'.repeat(s.length - 4) + s.slice(-4) : '****');
const render = (tpl, data) => tpl?.replace(/\{\{(\w+)\}\}/g, (_, k) => String(data[k] ?? '')) ?? null;

// stand-in for a real provider (MSG91, Amazon SES...). Only this function changes later.
async function fakeSend({ channel, to, subject, text }) {
  if (process.env.FAKE_NOTIFY_FAIL === '1') throw new Error('Provider unavailable');
  console.log(`[${channel} to ${mask(to)}]${subject ? ` ${subject}:` : ''} ${text}`);
  return 'fake_' + Date.now();
}

export async function sendDue(limit = 20) {
  // give back rows stuck in Sending (e.g. the server crashed mid-send)
  await pool.query(
    `update "Common"."Notifications" set "Status" = 'Queued'
      where "Status" = 'Sending' and "ScheduledFor" < now() - interval '5 minutes'`);

  // claim a batch; skip locked so two servers never send the same message
  const { rows } = await pool.query(
    `update "Common"."Notifications" set "Status" = 'Sending', "Attempts" = "Attempts" + 1, "ScheduledFor" = now()
      where "NotificationId" in (
        select "NotificationId" from "Common"."Notifications"
         where "Status" = 'Queued' and "ScheduledFor" <= now()
         order by "ScheduledFor" limit $1 for update skip locked)
      returning "NotificationId", "TemplateId", "UserId", "Channel", "Payload", "Attempts"`, [limit]);

  for (const n of rows) {
    try {
      const { rows: [t] } = await pool.query(
        `select "Subject", "BodyText" from "Common"."NotificationTemplates" where "TemplateId" = $1`, [n.TemplateId]);
      const { rows: [u] } = await pool.query(
        `select "Email", "Mobile" from "Common"."Users" where "UserId" = $1`, [n.UserId]);
      const col = CONTACT[n.Channel];
      const to = col ? u?.[col] : `user:${n.UserId}`;
      if (!to) {
        await pool.query(
          `update "Common"."Notifications" set "Status" = 'Suppressed', "ErrorMessage" = 'No contact on file'
            where "NotificationId" = $1`, [n.NotificationId]);
        continue;
      }
      const providerId = await fakeSend({
        channel: n.Channel, to, subject: render(t.Subject, n.Payload), text: render(t.BodyText, n.Payload),
      });
      await pool.query(
        `update "Common"."Notifications"
            set "Status" = 'Sent', "SentAt" = now(), "ProviderMessageId" = $2, "ErrorMessage" = null
          where "NotificationId" = $1`, [n.NotificationId, providerId]);
    } catch (e) {
      // retry after 1 min, then 2 min; give up after MAX_ATTEMPTS
      await pool.query(
        `update "Common"."Notifications"
            set "Status" = $2::varchar, "ErrorMessage" = $3, "ScheduledFor" = now() + make_interval(mins => $4)
          where "NotificationId" = $1`,
        [n.NotificationId, n.Attempts >= MAX_ATTEMPTS ? 'Failed' : 'Queued', e.message.slice(0, 500), n.Attempts]);
    }
  }
  return rows.length;
}

export function startNotificationSender(intervalMs = 5000) {
  let busy = false;
  setInterval(async () => {
    if (busy) return;
    busy = true;
    try { await sendDue(); } catch (e) { console.error('[notify]', e.message); } finally { busy = false; }
  }, intervalMs);
}