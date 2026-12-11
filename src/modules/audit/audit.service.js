const db = require('../../config/database');
const Joi = require('joi');

const auditSchema = Joi.object({
  actor_id: Joi.string().guid().allow(null).default(null),

  actor_role: Joi.string()
    .valid('candidate', 'assessor', 'admin', 'system', 'anonymous', 'employer')
    .required(),

  action: Joi.string()
    .pattern(/^[a-z][a-z0-9_.-]+$/)
    .max(100)
    .required(),

  resource_type: Joi.string()
    .pattern(/^[a-z][a-z0-9_]+$/)
    .max(80)
    .required(),

  resource_id: Joi.string().guid().allow(null).default(null),

  outcome: Joi.string()
    .valid('success', 'failure', 'denied')
    .default('success'),

  request_id: Joi.string().max(150).allow(null).default(null),

  metadata: Joi.object({
    previous_status: Joi.string().max(50),
    new_status: Joi.string().max(50),
    review_type: Joi.string().valid('primary', 'secondary'),
    version_number: Joi.number().integer().positive(),
    reason_code: Joi.string()
      .pattern(/^[A-Z0-9_]+$/)
      .max(100),
    expires_in_days: Joi.number().integer().min(1).max(30),
    calculation_method: Joi.string().valid('primary', 'average', 'moderated'),
  })
    .unknown(false)
    .default({}),
}).unknown(false);

async function recordAuditEvent(event, connection = db) {
  const { error, value } = auditSchema.validate(event, {
    abortEarly: false,
    convert: false,
  });

  if (error) {
    throw new Error('Invalid audit event');
  }

  const [record] = await connection('audit_logs')
    .insert({
      ...value,
      metadata: JSON.stringify(value.metadata),
    })
    .returning(['id', 'created_at']);

  return record;
}

module.exports = {
  recordAuditEvent,
};
