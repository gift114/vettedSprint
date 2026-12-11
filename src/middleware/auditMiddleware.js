const logger = require('../config/logger');
const { recordAuditEvent } = require('../modules/audit/audit.service');

const { findAuditEvent } = require('../modules/audit/audit.events');

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function auditMiddleware(req, res, next) {
  const path = req.path;
  const event = findAuditEvent(req.method, path);

  if (!event) {
    return next();
  }

  let resourceId = null;
  const originalJson = res.json;

  res.json = function (body) {
    const data = body?.data;

    if (body?.success && data) {
      const id =
        data.id ?? data.user?.id ?? data.assignment?.id ?? data.report?.id;

      if (typeof id === 'string' && uuidPattern.test(id)) {
        resourceId = id;
      }
    }

    return originalJson.call(this, body);
  };

  res.once('finish', () => {
    const transactionalActions = new Set([
      'account.status_change',
      'task.publish',
      'submission.finalize',
      'assessment.finalize',
      'assessment.moderate',
      'report.issue',
      'share.create',
      'share.revoke',
    ]);

    if (
      res.statusCode >= 200 &&
      res.statusCode < 300 &&
      transactionalActions.has(event.action)
    ) {
      return;
    }

    const status = res.statusCode;

    const outcome =
      status >= 200 && status < 300
        ? 'success'
        : [401, 403, 429].includes(status)
          ? 'denied'
          : 'failure';

    const actorRole =
      req.user?.role ??
      (path.startsWith('/employer/') ? 'employer' : 'anonymous');

    const match = path.match(event.pattern);

    const routeIds = (match?.slice(1) ?? []).filter((id) =>
      uuidPattern.test(id)
    );

    if (routeIds.length > 0) {
      resourceId =
        event.resourceType === 'task_version'
          ? (routeIds[1] ?? null)
          : routeIds[0];
    }

    recordAuditEvent({
      actor_id: req.user?.id ?? null,
      actor_role: actorRole,
      action: event.action,
      resource_type: event.resourceType,
      resource_id: resourceId,
      outcome,
      request_id:
        req.id === null || req.id === undefined
          ? null
          : String(req.id).slice(0, 150),
      metadata: {},
    }).catch(() => {
      logger.error(
        {
          action: event.action,
          requestId: req.id,
        },
        'Audit event persistence failed'
      );
    });
  });

  next();
}

module.exports = auditMiddleware;
