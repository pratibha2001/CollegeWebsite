import { Router } from 'express';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { searchAudit } from './audit.service.js';

const router = Router();
router.get('/', authenticate, requirePermission('AUDIT_VIEW'), async (req, res, next) => {
  try {
    const { entityType, entityId, actorUserId, limit } = req.query;
    res.json(await searchAudit({ entityType, entityId, actorUserId, limit }));
  } catch (e) { next(e); }
});
export default router;