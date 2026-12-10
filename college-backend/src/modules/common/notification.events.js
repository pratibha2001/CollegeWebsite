import { enqueue } from './notification.service.js';

const TEMPLATE_FOR = { ApplicationAccepted: 'APPLICATION_ACCEPTED', StudentGraduated: 'STUDENT_GRADUATED' };

// returns an outbox handler for one event type
export const notifyOn = (eventType) => async (client, data) => {
  const p = data.Payload ?? data;
  if (!p.userId) return;
  await enqueue(client, {
    templateCode: TEMPLATE_FOR[eventType], userId: p.userId, data: p,
    idempotencyKey: `${eventType}:${p.applicationId ?? p.studentId}`,
  });
};