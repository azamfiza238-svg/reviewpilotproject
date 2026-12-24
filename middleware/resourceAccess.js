const mongoose = require('mongoose');

/**
 * Resource-Level Access Control (ABAC / Anti-IDOR Middleware)
 * Assignment 2 Requirement - OWASP A01: Broken Access Control (BOLA / IDOR) Mitigation.
 *
 * Verifies that the requested resource ID in `req.params[idParam]`
 * strictly belongs to the authenticated user (`req.user._id`).
 *
 * Prevents attackers from accessing or modifying another user's accounts,
 * businesses, reviews, or transactions simply by manipulating URL parameters.
 */
const verifyOwnership = (modelName, idParam = 'id', ownerField = 'userId') => {
  return async (req, res, next) => {
    try {
      const resourceId = req.params[idParam];

      if (!resourceId || !mongoose.isValidObjectId(resourceId)) {
        return res.status(400).json({ success: false, message: 'Invalid resource ID format' });
      }

      const Model = mongoose.model(modelName);
      const resource = await Model.findById(resourceId);

      if (!resource) {
        return res.status(404).json({ success: false, message: `${modelName} not found` });
      }

      // Admins bypass resource ownership checks
      if (req.user && req.user.role === 'admin') {
        req.resource = resource;
        return next();
      }

      // Check owner field (e.g. resource.userId or for reviews resource.businessId.userId)
      let ownerId = resource[ownerField];

      // Handle nested business ownership (e.g., Review -> Business -> User)
      if (!ownerId && resource.businessId) {
        const Business = mongoose.model('Business');
        const biz = await Business.findById(resource.businessId);
        if (biz) ownerId = biz.userId;
      }

      if (!ownerId || ownerId.toString() !== req.user._id.toString()) {
        // Log unauthorized IDOR tampering attempt in AuditLog
        try {
          const AuditLog = mongoose.model('AuditLog');
          await AuditLog.create({
            userId: req.user._id,
            action: 'security.idor_blocked',
            resource: modelName,
            resourceId,
            ipAddress: req.ip
          });
        } catch {}

        return res.status(403).json({
          success: false,
          error: 'Forbidden: IDOR Violation Detected',
          message: 'Access Denied: You are not authorized to view or modify this resource.'
        });
      }

      // Attach verified resource to request for downstream handlers
      req.resource = resource;
      next();
    } catch (err) {
      next(err);
    }
  };
};

module.exports = { verifyOwnership };
