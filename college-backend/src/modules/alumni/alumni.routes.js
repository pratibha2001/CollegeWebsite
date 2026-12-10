import { Router } from 'express';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { getMyProfile, activateProfile,updateMyProfile,searchDirectory } from './alumni.service.js';
import { listMentors, requestMentorship, listMyMentorship, actOnMentorship } from './mentorship.service.js';
import { postJob, listOpenJobs, listMyJobs, moderationQueue, moderateJob } from './jobs.service.js';
import { createEvent, listUpcoming, registerForEvent, myRegistrations, cancelRegistration, checkIn } from './event.service.js';
import { createCampaign, listCampaigns, donorWall, myDonations } from './donation.service.js';


const router = Router();

router.get('/profile', authenticate, requirePermission('ALUMNI_SELF'), async (req, res, next) => {
  try { res.json(await getMyProfile(req.user.id)); } catch (e) { next(e); }
});

router.post('/profile/activate', authenticate, requirePermission('ALUMNI_SELF'), async (req, res, next) => {
  try {
    const { directoryOptIn, mentorshipOptIn, consent } = req.body ?? {};
    res.status(201).json(await activateProfile(req.user.id, { directoryOptIn, mentorshipOptIn, consent, ip: req.ip }));
  } catch (e) { next(e); }
});

router.patch('/profile', authenticate, requirePermission('ALUMNI_SELF'), async (req, res, next) => {
  try { res.json(await updateMyProfile(req.user.id, req.body ?? {})); } catch (e) { next(e); }
});

router.get('/directory', authenticate, requirePermission('ALUMNI_SELF'), async (req, res, next) => {
  try {
    const { q, programmeId, graduationYear, page } = req.query;
    res.json(await searchDirectory({ q, programmeId, graduationYear, page }));
  } catch (e) { next(e); }
});


router.get('/mentors', authenticate, requirePermission('MENTORSHIP_REQUEST'), async (req, res, next) => {
  try { res.json(await listMentors()); } catch (e) { next(e); }
});
router.post('/mentorship/requests', authenticate, requirePermission('MENTORSHIP_REQUEST'), async (req, res, next) => {
  try { res.status(201).json(await requestMentorship(req.user.id, req.body ?? {})); } catch (e) { next(e); }
});
router.get('/mentorship/requests', authenticate, async (req, res, next) => {
  try { res.json(await listMyMentorship(req.user.id, req.query.as)); } catch (e) { next(e); }
});
router.post('/mentorship/requests/:id/:action', authenticate, async (req, res, next) => {
  try { res.json(await actOnMentorship(req.user.id, Number(req.params.id), req.params.action)); } catch (e) { next(e); }
});


router.post('/jobs', authenticate, requirePermission('JOB_POST'), async (req, res, next) => {
  try { res.status(201).json(await postJob(req.user.id, req.body ?? {})); } catch (e) { next(e); }
});
router.get('/jobs', authenticate, requirePermission('JOB_VIEW'), async (req, res, next) => {
  try { res.json(await listOpenJobs({ q: req.query.q, employmentType: req.query.employmentType })); } catch (e) { next(e); }
});
router.get('/jobs/mine', authenticate, requirePermission('JOB_POST'), async (req, res, next) => {
  try { res.json(await listMyJobs(req.user.id)); } catch (e) { next(e); }
});
router.get('/staff/jobs', authenticate, requirePermission('JOB_MODERATE'), async (req, res, next) => {
  try { res.json(await moderationQueue()); } catch (e) { next(e); }
});
router.post('/staff/jobs/:id/:decision', authenticate, requirePermission('JOB_MODERATE'), async (req, res, next) => {
  try {
    res.json(await moderateJob({ staffUserId: req.user.id, jobId: Number(req.params.id), decision: req.params.decision }));
  } catch (e) { next(e); }
});


router.post('/staff/events', authenticate, requirePermission('EVENT_MANAGE'), async (req, res, next) => {
  try { res.status(201).json(await createEvent(req.user.id, req.body ?? {})); } catch (e) { next(e); }
});
router.get('/events', authenticate, requirePermission('EVENT_REGISTER'), async (req, res, next) => {
  try { res.json(await listUpcoming()); } catch (e) { next(e); }
});
router.get('/events/registrations/mine', authenticate, requirePermission('EVENT_REGISTER'), async (req, res, next) => {
  try { res.json(await myRegistrations(req.user.id)); } catch (e) { next(e); }
});
router.post('/events/:id/register', authenticate, requirePermission('EVENT_REGISTER'), async (req, res, next) => {
  try { res.status(201).json(await registerForEvent(req.user.id, Number(req.params.id), req.body ?? {})); } catch (e) { next(e); }
});
router.post('/events/registrations/:id/cancel', authenticate, requirePermission('EVENT_REGISTER'), async (req, res, next) => {
  try { res.json(await cancelRegistration(req.user.id, Number(req.params.id))); } catch (e) { next(e); }
});

router.post('/staff/events/:id/check-in', authenticate, requirePermission('EVENT_MANAGE'), async (req, res, next) => {
  try { res.json(await checkIn(Number(req.params.id), req.body?.ticketCode)); } catch (e) { next(e); }
});


router.post('/staff/campaigns', authenticate, requirePermission('CAMPAIGN_MANAGE'), async (req, res, next) => {
  try { res.status(201).json(await createCampaign(req.body ?? {})); } catch (e) { next(e); }
});
router.get('/campaigns', authenticate, requirePermission('DONATE'), async (req, res, next) => {
  try { res.json(await listCampaigns()); } catch (e) { next(e); }
});
router.get('/campaigns/:id/donors', authenticate, requirePermission('DONATE'), async (req, res, next) => {
  try { res.json(await donorWall(Number(req.params.id))); } catch (e) { next(e); }
});
router.get('/donations/mine', authenticate, requirePermission('DONATE'), async (req, res, next) => {
  try { res.json(await myDonations(req.user.id)); } catch (e) { next(e); }
});

export default router;