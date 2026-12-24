const express = require('express');
const router = express.Router();
const { handleSoapRequest } = require('../controllers/soapController');

// SOAP 1.1 Web Service Endpoint
// Supports:
//   GET  /api/soap?wsdl  -> Returns WSDL contract
//   GET  /api/soap       -> Returns service documentation
//   POST /api/soap       -> Executes SOAP operations
router.get('/', handleSoapRequest);
router.post('/', handleSoapRequest);

module.exports = router;
