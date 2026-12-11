const express = require('express');

const router = express.Router();

const auditMiddleware = require('../middleware/auditMiddleware');

router.use(auditMiddleware);

router.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Skills Assessment Platform API',
    version: 'v1',
  });
});

router.use('/accounts', require('../modules/accounts/accounts.routes'));

router.use('/tasks', require('../modules/tasks/tasks.routes'));

router.use(
  '/submissions',
  require('../modules/submissions/submissions.routes')
);

router.use(
  '/assignments',
  require('../modules/assignments/assignments.routes')
);

router.use('/results', require('../modules/scoring/results.routes'));

router.use('/reports', require('../modules/reports/reports.routes'));

router.use('/sharing', require('../modules/sharing/sharing.routes'));

router.use('/employer', require('../modules/sharing/employer.routes'));

router.use(
  '/verification',
  require('../modules/verification/verification.routes')
);

router.use('/audit', require('../modules/audit/audit.routes'));
router.use('/metrics', require('../modules/metrics/metrics.routes'));

module.exports = router;
