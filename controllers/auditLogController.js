const mongoose = require('mongoose');
const AuditLog = mongoose.model('AuditLog');
const WebhookEvent = mongoose.model('WebhookEvent');

// @desc    Get audit logs (admin: all, user: own)
// @route   GET /api/audit-logs
// @access  Private
const getAuditLogs = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    // Regular users only see their own logs
    const filter = req.user.role === 'admin' ? {} : { userId: req.user._id };
    if (req.query.action) filter.action = req.query.action;

    const [logs, total] = await Promise.all([
      AuditLog.find(filter)
        .populate('userId', 'name email')
        .sort({ timestamp: -1 })
        .skip(skip)
        .limit(limit),
      AuditLog.countDocuments(filter)
    ]);

    res.json({
      success: true,
      data: logs,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get Webhook event history
// @route   GET /api/audit-logs/webhooks
// @access  Private
const getWebhookEvents = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    const filter = {};
    if (req.query.eventType) filter.eventType = req.query.eventType;
    if (req.query.status) filter.status = req.query.status;

    const [events, total] = await Promise.all([
      WebhookEvent.find(filter)
        .sort({ receivedAt: -1 })
        .skip(skip)
        .limit(limit),
      WebhookEvent.countDocuments(filter)
    ]);

    res.json({
      success: true,
      data: events,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { getAuditLogs, getWebhookEvents };
