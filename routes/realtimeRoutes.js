const express = require('express');
const router = express.Router();
const { handleSseConnection, getRealtimeStats } = require('../services/realtimeService');
const { protect } = require('../middleware/auth');

router.use(protect);

// SSE Stream endpoint (Assignment 1 Requirement)
// Route: GET /api/realtime/stream
router.get('/stream', handleSseConnection);

// Connection statistics
router.get('/stats', (req, res) => {
  res.json({
    success: true,
    data: getRealtimeStats()
  });
});

module.exports = router;
