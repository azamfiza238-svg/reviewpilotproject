const express = require('express');
const router = express.Router();
const { handleJsonRpc } = require('../controllers/rpcController');

// JSON-RPC 2.0 Endpoint (Assignment 1 Requirement)
// Route: POST /api/rpc
router.post('/', handleJsonRpc);

// Route: GET /api/rpc - Documentation & health
router.get('/', (req, res) => {
  res.json({
    jsonrpc: '2.0',
    service: 'ReviewPilot JSON-RPC 2.0 Calculation Service',
    description: 'Complies with JSON-RPC 2.0 Specification for internal mathematical & computational procedures',
    methods: [
      'calculateOrderTotal',
      'applyDiscount',
      'calculateSentimentWeight',
      'systemListMethods'
    ],
    sampleRequest: {
      jsonrpc: '2.0',
      method: 'calculateOrderTotal',
      params: {
        items: [
          { name: 'Review Subscription Tier A', price: 49.99, quantity: 1 },
          { name: 'AI Generation Credits', price: 15.00, quantity: 2 }
        ],
        taxRate: 0.08,
        shipping: 0.00
      },
      id: 1
    }
  });
});

module.exports = router;
