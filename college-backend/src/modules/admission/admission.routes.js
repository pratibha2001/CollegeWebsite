import { Router } from 'express';
import pool from '../../config/db.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { parsePersonal, parseAcademics } from './validation.js';
import { createDraft, listMine, savePersonal, saveAcademics, submitApplication, respondToOffer } from './application.service.js';
import { requestGuardianConsent, confirmGuardianConsent } from './guardian.service.js';
import { listQueue, getApplicationDetail, startReview, verifyDocument, completeReview } from './review.service.js';
import multer from 'multer';
import { uploadDocument } from './document.service.js';
import { generateMeritList, getMeritList, publishMeritList } from './merit.service.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });

const router = Router();

router.get('/programmes', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `select p."ProgrammeId" as id, p."ProgrammeCode" as code, p."ProgrammeName" as name,
              d."DepartmentName" as department, p."Level" as level,
              p."DurationMonths" as "durationMonths", w."AcademicYear" as "academicYear",
              w."ApplicationFeePaise" / 100.0 as "applicationFeeRupees", w."ClosesAt" as "closesAt"
       from "Admission"."ApplicationWindows" w
       join "Academics"."Programmes" p on p."ProgrammeId" = w."ProgrammeId"
       join "Academics"."Departments" d on d."DepartmentId" = p."DepartmentId"
       where p."IsActive" and now() between w."OpensAt" and w."ClosesAt"
       order by p."ProgrammeName"`
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/applications',
  authenticate,
  requirePermission('APPLICATION_CREATE_OWN'),
  async (req, res, next) => {
    try {
      const programmeId = Number(req.body.programmeId);
      const intakeMonth = req.body.intakeMonth === undefined ? 8 : Number(req.body.intakeMonth);
      if (!Number.isInteger(programmeId) || !Number.isInteger(intakeMonth) || intakeMonth < 1 || intakeMonth > 12) {
        return res.status(400).json({ error: 'programmeId and a valid intakeMonth (1-12) are required' });
      }
      const result = await createDraft({ userId: req.user.id, programmeId, intakeMonth });
      res.status(result.created ? 201 : 200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/applications/mine',
  authenticate,
  requirePermission('APPLICATION_CREATE_OWN'),
  async (req, res, next) => {
    try {
      res.json(await listMine(req.user.id));
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/applications/:id/personal',
  authenticate,
  requirePermission('APPLICATION_CREATE_OWN'),
  async (req, res, next) => {
    try {
      const applicationId = Number(req.params.id);
      if (!Number.isInteger(applicationId)) {
        return res.status(400).json({ error: 'Invalid application id' });
      }
      const { value, errors } = parsePersonal(req.body);
      if (errors) return res.status(400).json({ errors });
      res.json(await savePersonal({ userId: req.user.id, applicationId, data: value }));
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/applications/:id/academics',
  authenticate,
  requirePermission('APPLICATION_CREATE_OWN'),
  async (req, res, next) => {
    try {
      const applicationId = Number(req.params.id);
      if (!Number.isInteger(applicationId)) {
        return res.status(400).json({ error: 'Invalid application id' });
      }
      const { value, errors } = parseAcademics(req.body);
      if (errors) return res.status(400).json({ errors });
      res.json(await saveAcademics({ userId: req.user.id, applicationId, records: value }));
    } catch (err) {
      next(err);
    }
  }
);


router.post(
  '/applications/:id/documents',
  authenticate,
  requirePermission('APPLICATION_CREATE_OWN'),
  upload.single('file'),
  async (req, res, next) => {
    try {
      const applicationId = Number(req.params.id);
      if (!Number.isInteger(applicationId)) {
        return res.status(400).json({ error: 'Invalid application id' });
      }
      const result = await uploadDocument({
        userId: req.user.id, applicationId, typeCode: req.body.typeCode, file: req.file,
      });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/applications/:id/guardian-consent/request',
  authenticate,
  requirePermission('APPLICATION_CREATE_OWN'),
  async (req, res, next) => {
    try {
      const applicationId = Number(req.params.id);
      if (!Number.isInteger(applicationId)) return res.status(400).json({ error: 'Invalid application id' });
      res.json(await requestGuardianConsent({ userId: req.user.id, applicationId, ip: req.ip }));
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/applications/:id/guardian-consent/verify',
  authenticate,
  requirePermission('APPLICATION_CREATE_OWN'),
  async (req, res, next) => {
    try {
      const applicationId = Number(req.params.id);
      if (!Number.isInteger(applicationId)) return res.status(400).json({ error: 'Invalid application id' });
      const code = String(req.body?.code ?? '');
      if (!/^\d{6}$/.test(code)) return res.status(400).json({ error: 'A 6-digit code is required' });
      res.json(await confirmGuardianConsent({ userId: req.user.id, applicationId, code, ip: req.ip }));
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/applications/:id/submit',
  authenticate,
  requirePermission('APPLICATION_CREATE_OWN'),
  async (req, res, next) => {
    try {
      const applicationId = Number(req.params.id);
      if (!Number.isInteger(applicationId)) return res.status(400).json({ error: 'Invalid application id' });
      if (req.body?.declarationAccepted !== true) {
        return res.status(400).json({ error: 'You must accept the declaration' });
      }
      const result = await submitApplication({ userId: req.user.id, applicationId });
      if (!result.submitted) {
        return res.status(422).json({ error: 'Application is incomplete', missing: result.missing });
      }
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

const STATUSES = ['Submitted', 'UnderReview'];

router.get('/review/queue', authenticate, requirePermission('APPLICATION_REVIEW'), async (req, res, next) => {
  try {
    const status = req.query.status ?? 'Submitted';
    if (!STATUSES.includes(status)) return res.status(400).json({ error: `status must be one of ${STATUSES.join(', ')}` });
    res.json(await listQueue({ status }));
  } catch (err) {
    next(err);
  }
});

router.get('/review/applications/:id', authenticate, requirePermission('APPLICATION_REVIEW'), async (req, res, next) => {
  try {
    const applicationId = Number(req.params.id);
    if (!Number.isInteger(applicationId)) return res.status(400).json({ error: 'Invalid application id' });
    res.json(await getApplicationDetail(applicationId));
  } catch (err) {
    next(err);
  }
});

router.post('/review/applications/:id/start', authenticate, requirePermission('APPLICATION_REVIEW'), async (req, res, next) => {
  try {
    const applicationId = Number(req.params.id);
    if (!Number.isInteger(applicationId)) return res.status(400).json({ error: 'Invalid application id' });
    res.json(await startReview({ staffUserId: req.user.id, applicationId }));
  } catch (err) {
    next(err);
  }
});

router.post('/review/documents/:docId/verify', authenticate, requirePermission('APPLICATION_REVIEW'), async (req, res, next) => {
  try {
    const documentId = Number(req.params.docId);
    const { decision, reason } = req.body ?? {};
    if (!Number.isInteger(documentId)) return res.status(400).json({ error: 'Invalid document id' });
    if (!['Verified', 'Rejected'].includes(decision)) return res.status(400).json({ error: 'decision must be Verified or Rejected' });
    if (decision === 'Rejected' && !reason?.trim()) return res.status(400).json({ error: 'A reason is required when rejecting' });
    res.json(await verifyDocument({ staffUserId: req.user.id, documentId, decision, reason: reason?.trim() }));
  } catch (err) {
    next(err);
  }
});

router.post('/review/applications/:id/complete', authenticate, requirePermission('APPLICATION_REVIEW'), async (req, res, next) => {
  try {
    const applicationId = Number(req.params.id);
    if (!Number.isInteger(applicationId)) return res.status(400).json({ error: 'Invalid application id' });
    res.json(await completeReview({ staffUserId: req.user.id, applicationId, note: req.body?.note }));
  } catch (err) {
    next(err);
  }
});

router.post('/merit-lists', authenticate, requirePermission('MERITLIST_APPROVE'), async (req, res, next) => {
  try {
    const programmeId = Number(req.body?.programmeId);
    const waitlistSize = Number(req.body?.waitlistSize ?? 10);
    if (!Number.isInteger(programmeId) || !Number.isInteger(waitlistSize) || waitlistSize < 0) {
      return res.status(400).json({ error: 'programmeId and a whole-number waitlistSize are required' });
    }
    res.status(201).json(await generateMeritList({ staffUserId: req.user.id, programmeId, waitlistSize }));
  } catch (err) {
    next(err);
  }
});

router.get('/merit-lists/:id', authenticate, requirePermission('APPLICATION_REVIEW'), async (req, res, next) => {
  try {
    const meritListId = Number(req.params.id);
    if (!Number.isInteger(meritListId)) return res.status(400).json({ error: 'Invalid merit list id' });
    res.json(await getMeritList(meritListId));
  } catch (err) {
    next(err);
  }
});

router.post('/merit-lists/:id/publish', authenticate, requirePermission('MERITLIST_APPROVE'), async (req, res, next) => {
  try {
    const meritListId = Number(req.params.id);
    if (!Number.isInteger(meritListId)) return res.status(400).json({ error: 'Invalid merit list id' });
    res.json(await publishMeritList({ staffUserId: req.user.id, meritListId }));
  } catch (err) {
    next(err);
  }
});

router.post('/applications/:id/offer-response', authenticate, requirePermission('APPLICATION_CREATE_OWN'), async (req, res, next) => {
  try {
    const applicationId = Number(req.params.id);
    if (!Number.isInteger(applicationId)) return res.status(400).json({ error: 'Invalid application id' });
    const { decision } = req.body ?? {};
    if (!['Accept', 'Decline'].includes(decision)) return res.status(400).json({ error: 'decision must be Accept or Decline' });
    res.json(await respondToOffer({ userId: req.user.id, applicationId, accept: decision === 'Accept' }));
  } catch (err) {
    next(err);
  }
});

router.post('/applications/:id/resubmit', authenticate, requirePermission('APPLICATION_CREATE_OWN'), async (req, res, next) => {
  try {
    const applicationId = Number(req.params.id);
    if (!Number.isInteger(applicationId)) return res.status(400).json({ error: 'Invalid application id' });
    res.json(await resubmitDocuments({ userId: req.user.id, applicationId }));
  } catch (err) {
    next(err);
  }
});

export default router;

