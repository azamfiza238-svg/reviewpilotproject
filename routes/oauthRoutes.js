const express = require('express');
const router = express.Router();
const { authorize, token, userinfo } = require('../controllers/oauthController');

// OAuth 2.0 Identity Provider Endpoints (Assignment 2 Requirement)
router.get('/authorize', authorize);
router.post('/token', token);
router.get('/userinfo', userinfo);

module.exports = router;
