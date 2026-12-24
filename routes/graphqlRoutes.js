const express = require('express');
const router = express.Router();
const { handleGraphQL } = require('../controllers/graphqlController');

// GraphQL Endpoint (Assignment 1 Requirement)
// Supports both POST and GET queries
router.post('/', handleGraphQL);
router.get('/', handleGraphQL);

module.exports = router;
