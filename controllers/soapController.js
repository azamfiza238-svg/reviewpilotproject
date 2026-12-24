const mongoose = require('mongoose');
const { XMLParser, XMLBuilder } = require('fast-xml-parser');
const jwt = require('jsonwebtoken');

const Business = mongoose.model('Business');
const Review = mongoose.model('Review');
const User = mongoose.model('User');
const { dispatchWebhookEvent } = require('../utils/webhook');

// Target namespace for ReviewPilot SOAP Service
const SOAP_NS = 'http://reviewpilot.io/soap/v1';

// Build the formal WSDL 1.1 document
function getWSDL(hostUrl = 'http://localhost:5000') {
  return `<?xml version="1.0" encoding="UTF-8"?>
<definitions name="ReviewPilotSoapService"
  targetNamespace="${SOAP_NS}"
  xmlns="${SOAP_NS}"
  xmlns:tns="${SOAP_NS}"
  xmlns:soap="http://schemas.xmlsoap.org/wsdl/soap/"
  xmlns:xsd="http://www.w3.org/2001/XMLSchema"
  xmlns:wsdl="http://schemas.xmlsoap.org/wsdl/">

  <types>
    <xsd:schema targetNamespace="${SOAP_NS}" elementFormDefault="qualified">
      <!-- GetBusinessSummary Elements -->
      <xsd:element name="GetBusinessSummaryRequest">
        <xsd:complexType>
          <xsd:sequence>
            <xsd:element name="businessId" type="xsd:string" />
          </xsd:sequence>
        </xsd:complexType>
      </xsd:element>

      <xsd:element name="GetBusinessSummaryResponse">
        <xsd:complexType>
          <xsd:sequence>
            <xsd:element name="success" type="xsd:boolean" />
            <xsd:element name="businessId" type="xsd:string" />
            <xsd:element name="businessName" type="xsd:string" />
            <xsd:element name="category" type="xsd:string" />
            <xsd:element name="totalReviews" type="xsd:int" />
            <xsd:element name="averageRating" type="xsd:float" />
            <xsd:element name="status" type="xsd:string" />
          </xsd:sequence>
        </xsd:complexType>
      </xsd:element>

      <!-- SubmitReview Elements -->
      <xsd:element name="SubmitReviewRequest">
        <xsd:complexType>
          <xsd:sequence>
            <xsd:element name="businessId" type="xsd:string" />
            <xsd:element name="reviewerName" type="xsd:string" />
            <xsd:element name="starRating" type="xsd:int" />
            <xsd:element name="reviewText" type="xsd:string" />
          </xsd:sequence>
        </xsd:complexType>
      </xsd:element>

      <xsd:element name="SubmitReviewResponse">
        <xsd:complexType>
          <xsd:sequence>
            <xsd:element name="success" type="xsd:boolean" />
            <xsd:element name="reviewId" type="xsd:string" />
            <xsd:element name="status" type="xsd:string" />
            <xsd:element name="sentiment" type="xsd:string" />
            <xsd:element name="message" type="xsd:string" />
          </xsd:sequence>
        </xsd:complexType>
      </xsd:element>

      <!-- GetReviewAuditTrail Elements -->
      <xsd:element name="GetReviewAuditTrailRequest">
        <xsd:complexType>
          <xsd:sequence>
            <xsd:element name="reviewId" type="xsd:string" />
          </xsd:sequence>
        </xsd:complexType>
      </xsd:element>

      <xsd:element name="GetReviewAuditTrailResponse">
        <xsd:complexType>
          <xsd:sequence>
            <xsd:element name="success" type="xsd:boolean" />
            <xsd:element name="reviewId" type="xsd:string" />
            <xsd:element name="reviewerName" type="xsd:string" />
            <xsd:element name="status" type="xsd:string" />
            <xsd:element name="sentiment" type="xsd:string" />
            <xsd:element name="hasDraftReply" type="xsd:boolean" />
            <xsd:element name="hasPublishedReply" type="xsd:boolean" />
            <xsd:element name="updatedAt" type="xsd:string" />
          </xsd:sequence>
        </xsd:complexType>
      </xsd:element>
    </xsd:schema>
  </types>

  <!-- Message Definitions -->
  <message name="GetBusinessSummaryInput">
    <part name="parameters" element="tns:GetBusinessSummaryRequest" />
  </message>
  <message name="GetBusinessSummaryOutput">
    <part name="parameters" element="tns:GetBusinessSummaryResponse" />
  </message>

  <message name="SubmitReviewInput">
    <part name="parameters" element="tns:SubmitReviewRequest" />
  </message>
  <message name="SubmitReviewOutput">
    <part name="parameters" element="tns:SubmitReviewResponse" />
  </message>

  <message name="GetReviewAuditTrailInput">
    <part name="parameters" element="tns:GetReviewAuditTrailRequest" />
  </message>
  <message name="GetReviewAuditTrailOutput">
    <part name="parameters" element="tns:GetReviewAuditTrailResponse" />
  </message>

  <!-- PortType Operations -->
  <portType name="ReviewPilotSoapPortType">
    <operation name="GetBusinessSummary">
      <input message="tns:GetBusinessSummaryInput" />
      <output message="tns:GetBusinessSummaryOutput" />
    </operation>
    <operation name="SubmitReview">
      <input message="tns:SubmitReviewInput" />
      <output message="tns:SubmitReviewOutput" />
    </operation>
    <operation name="GetReviewAuditTrail">
      <input message="tns:GetReviewAuditTrailInput" />
      <output message="tns:GetReviewAuditTrailOutput" />
    </operation>
  </portType>

  <!-- SOAP Binding -->
  <binding name="ReviewPilotSoapBinding" type="tns:ReviewPilotSoapPortType">
    <soap:binding style="document" transport="http://schemas.xmlsoap.org/soap/http" />
    <operation name="GetBusinessSummary">
      <soap:operation soapAction="GetBusinessSummary" />
      <input><soap:body use="literal" /></input>
      <output><soap:body use="literal" /></output>
    </operation>
    <operation name="SubmitReview">
      <soap:operation soapAction="SubmitReview" />
      <input><soap:body use="literal" /></input>
      <output><soap:body use="literal" /></output>
    </operation>
    <operation name="GetReviewAuditTrail">
      <soap:operation soapAction="GetReviewAuditTrail" />
      <input><soap:body use="literal" /></input>
      <output><soap:body use="literal" /></output>
    </operation>
  </binding>

  <!-- Service Definition -->
  <service name="ReviewPilotSoapService">
    <documentation>ReviewPilot Enterprise SOAP 1.1 Web Service</documentation>
    <port name="ReviewPilotSoapPort" binding="tns:ReviewPilotSoapBinding">
      <soap:address location="${hostUrl}/api/soap" />
    </port>
  </service>
</definitions>`;
}

// Generate a SOAP Fault XML string
function buildSoapFault(faultCode, faultString, detail = '') {
  return `<?xml version="1.0" encoding="UTF-8"?>
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
  <soap:Body>
    <soap:Fault>
      <faultcode>soap:${faultCode}</faultcode>
      <faultstring>${escapeXml(faultString)}</faultstring>
      ${detail ? `<detail>${escapeXml(detail)}</detail>` : ''}
    </soap:Fault>
  </soap:Body>
</soap:Envelope>`;
}

// Helper: Escape XML special characters
function escapeXml(unsafe) {
  if (unsafe === undefined || unsafe === null) return '';
  return String(unsafe)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// Authenticate user from header, cookie, or SOAP Header
async function authenticateSoapUser(req, parsedEnvelope) {
  let token = null;

  // 1. Check HttpOnly cookie
  if (req.cookies && req.cookies.token) {
    token = req.cookies.token;
  }
  // 2. Check Authorization Bearer header
  else if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }
  // 3. Check custom header
  else if (req.headers['x-auth-token']) {
    token = req.headers['x-auth-token'];
  }
  // 4. Check SOAP Header: <soap:Header><AuthToken>...</AuthToken></soap:Header>
  else if (parsedEnvelope && parsedEnvelope.header && parsedEnvelope.header.AuthToken) {
    token = parsedEnvelope.header.AuthToken;
  }

  if (!token) return null;

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password');
    return user;
  } catch {
    return null;
  }
}

function stripNSPrefixes(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const normalized = {};
  for (const [key, value] of Object.entries(obj)) {
    const cleanKey = key.includes(':') ? key.split(':')[1] : key;
    normalized[cleanKey] = (typeof value === 'object' && value !== null) ? stripNSPrefixes(value) : value;
  }
  return normalized;
}

// Extract operation and body parameters regardless of XML prefix
function extractSoapBody(parsedXml) {
  if (!parsedXml) return null;

  // Find Envelope key
  const envKey = Object.keys(parsedXml).find(k => k.toLowerCase().endsWith('envelope'));
  if (!envKey) return null;

  const envelope = parsedXml[envKey];
  const bodyKey = Object.keys(envelope).find(k => k.toLowerCase().endsWith('body'));
  if (!bodyKey) return null;

  const body = envelope[bodyKey];
  const headerKey = Object.keys(envelope).find(k => k.toLowerCase().endsWith('header'));
  const header = headerKey ? stripNSPrefixes(envelope[headerKey]) : null;

  // Find the operation element inside Body
  const opKeys = Object.keys(body).filter(k => !k.startsWith('@_'));
  if (opKeys.length === 0) return { header, operation: null, params: {} };

  const rawOpName = opKeys[0];
  const opName = rawOpName.includes(':') ? rawOpName.split(':')[1] : rawOpName;

  return {
    header,
    operation: opName,
    params: stripNSPrefixes(body[rawOpName] || {})
  };
}

// Controller entry point
const handleSoapRequest = async (req, res) => {
  // 1. If ?wsdl is requested in GET or POST, return the WSDL
  if (req.query.wsdl !== undefined || req.url.toLowerCase().includes('?wsdl')) {
    const protocol = req.protocol || 'http';
    const host = req.get('host') || 'localhost:5000';
    const wsdl = getWSDL(`${protocol}://${host}`);
    res.set('Content-Type', 'application/xml; charset=utf-8');
    return res.status(200).send(wsdl);
  }

  // 2. If it's a GET request without ?wsdl, serve an informational description
  if (req.method === 'GET') {
    res.set('Content-Type', 'text/html; charset=utf-8');
    return res.status(200).send(`
      <!DOCTYPE html>
      <html>
        <head><title>ReviewPilot SOAP 1.1 Web Service</title></head>
        <body style="font-family: sans-serif; max-width: 800px; margin: 40px auto; line-height: 1.6; color: #333;">
          <h2>ReviewPilot SOAP 1.1 Web Service</h2>
          <p>This endpoint supports enterprise SOAP 1.1 messages with standard WSDL service definitions.</p>
          <p><strong>WSDL Contract:</strong> <a href="/api/soap?wsdl">/api/soap?wsdl</a></p>
          <h3>Supported Operations</h3>
          <ul>
            <li><code>GetBusinessSummary</code> - Retrieve business metrics and review counts</li>
            <li><code>SubmitReview</code> - Ingest a new customer review via enterprise message bus</li>
            <li><code>GetReviewAuditTrail</code> - Inquire review status and reply history</li>
          </ul>
        </body>
      </html>
    `);
  }

  // 3. Process POST SOAP message
  const rawBody = typeof req.body === 'string' ? req.body : (req.rawBody || '');
  if (!rawBody || rawBody.trim().length === 0) {
    res.set('Content-Type', 'text/xml; charset=utf-8');
    return res.status(400).send(buildSoapFault('Client', 'Empty SOAP request body'));
  }

  try {
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
      removeNSPrefix: true
    });

    const parsedXml = parser.parse(rawBody);
    const extracted = extractSoapBody(parsedXml);

    if (!extracted || !extracted.operation) {
      res.set('Content-Type', 'text/xml; charset=utf-8');
      return res.status(400).send(buildSoapFault('Client', 'Malformed SOAP Envelope or missing operation element'));
    }

    const { operation, params } = extracted;
    const authenticatedUser = await authenticateSoapUser(req, extracted);

    res.set('Content-Type', 'text/xml; charset=utf-8');

    // ─── Operation: GetBusinessSummary ──────────────────────────────────────────
    if (operation === 'GetBusinessSummary' || operation === 'GetBusinessSummaryRequest') {
      const businessId = params.businessId;
      if (!businessId || !mongoose.isValidObjectId(businessId)) {
        return res.status(400).send(buildSoapFault('Client', 'Invalid or missing businessId parameter'));
      }

      // Ownership scoping if authenticated
      const query = { _id: businessId };
      if (authenticatedUser) {
        query.userId = authenticatedUser._id;
      }

      const business = await Business.findOne(query);
      if (!business) {
        return res.status(404).send(buildSoapFault('Client', 'Business not found or access denied'));
      }

      const reviews = await Review.find({ businessId: business._id });
      const totalReviews = reviews.length;
      const averageRating = totalReviews > 0
        ? parseFloat((reviews.reduce((sum, r) => sum + (r.rating || 0), 0) / totalReviews).toFixed(1))
        : 0.0;

      const responseXml = `<?xml version="1.0" encoding="UTF-8"?>
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:tns="${SOAP_NS}">
  <soap:Body>
    <tns:GetBusinessSummaryResponse>
      <tns:success>true</tns:success>
      <tns:businessId>${escapeXml(business._id)}</tns:businessId>
      <tns:businessName>${escapeXml(business.businessName)}</tns:businessName>
      <tns:category>${escapeXml(business.category || 'General')}</tns:category>
      <tns:totalReviews>${totalReviews}</tns:totalReviews>
      <tns:averageRating>${averageRating}</tns:averageRating>
      <tns:status>${escapeXml(business.status || 'active')}</tns:status>
    </tns:GetBusinessSummaryResponse>
  </soap:Body>
</soap:Envelope>`;

      return res.status(200).send(responseXml);
    }

    // ─── Operation: SubmitReview ─────────────────────────────────────────────────
    if (operation === 'SubmitReview' || operation === 'SubmitReviewRequest') {
      const { businessId, reviewerName, starRating, reviewText } = params;

      if (!businessId || !mongoose.isValidObjectId(businessId)) {
        return res.status(400).send(buildSoapFault('Client', 'Invalid or missing businessId parameter'));
      }

      const business = await Business.findById(businessId);
      if (!business) {
        return res.status(404).send(buildSoapFault('Client', 'Target business does not exist'));
      }

      const rating = parseInt(starRating);
      if (isNaN(rating) || rating < 1 || rating > 5) {
        return res.status(400).send(buildSoapFault('Client', 'starRating must be an integer between 1 and 5'));
      }

      if (!reviewerName || !reviewText) {
        return res.status(400).send(buildSoapFault('Client', 'reviewerName and reviewText are required'));
      }

      // Basic sentiment calculation
      let sentiment = 'neutral';
      if (rating >= 4) sentiment = 'positive';
      else if (rating <= 2) sentiment = 'negative';

      const review = await Review.create({
        businessId: business._id,
        reviewId: `soap_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        authorName: String(reviewerName || 'Anonymous').trim(),
        rating,
        comment: String(reviewText || '').trim(),
        reviewDate: new Date(),
        sentiment,
        replyStatus: 'pending',
        source: 'manual'
      });

      // Dispatch Webhook event asynchronously
      dispatchWebhookEvent('review.created', {
        reviewId: review._id.toString(),
        businessId: business._id.toString(),
        authorName: review.authorName,
        rating: review.rating,
        source: 'soap_submission'
      }, { userId: business.userId, businessId: business._id });

      const responseXml = `<?xml version="1.0" encoding="UTF-8"?>
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:tns="${SOAP_NS}">
  <soap:Body>
    <tns:SubmitReviewResponse>
      <tns:success>true</tns:success>
      <tns:reviewId>${escapeXml(review._id)}</tns:reviewId>
      <tns:status>${escapeXml(review.replyStatus)}</tns:status>
      <tns:sentiment>${escapeXml(review.sentiment)}</tns:sentiment>
      <tns:message>Review accepted and queued for AI reply processing</tns:message>
    </tns:SubmitReviewResponse>
  </soap:Body>
</soap:Envelope>`;

      return res.status(200).send(responseXml);
    }

    // ─── Operation: GetReviewAuditTrail ──────────────────────────────────────────
    if (operation === 'GetReviewAuditTrail' || operation === 'GetReviewAuditTrailRequest') {
      const reviewId = params.reviewId;
      if (!reviewId || !mongoose.isValidObjectId(reviewId)) {
        return res.status(400).send(buildSoapFault('Client', 'Invalid or missing reviewId parameter'));
      }

      const review = await Review.findById(reviewId).populate('businessId', 'userId businessName');
      if (!review) {
        return res.status(404).send(buildSoapFault('Client', 'Review not found'));
      }

      // Check ownership if user is authenticated
      if (authenticatedUser && review.businessId && review.businessId.userId) {
        if (review.businessId.userId.toString() !== authenticatedUser._id.toString()) {
          return res.status(403).send(buildSoapFault('Client', 'Forbidden: Cross-user review access denied'));
        }
      }

      const hasDraftReply = Boolean(review.aiReplyText || review.editedReplyText);
      const hasPublishedReply = review.replyStatus === 'sent';

      const responseXml = `<?xml version="1.0" encoding="UTF-8"?>
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:tns="${SOAP_NS}">
  <soap:Body>
    <tns:GetReviewAuditTrailResponse>
      <tns:success>true</tns:success>
      <tns:reviewId>${escapeXml(review._id)}</tns:reviewId>
      <tns:reviewerName>${escapeXml(review.authorName || 'Anonymous')}</tns:reviewerName>
      <tns:status>${escapeXml(review.replyStatus)}</tns:status>
      <tns:sentiment>${escapeXml(review.sentiment)}</tns:sentiment>
      <tns:hasDraftReply>${hasDraftReply}</tns:hasDraftReply>
      <tns:hasPublishedReply>${hasPublishedReply}</tns:hasPublishedReply>
      <tns:updatedAt>${escapeXml(review.updatedAt ? review.updatedAt.toISOString() : new Date().toISOString())}</tns:updatedAt>
    </tns:GetReviewAuditTrailResponse>
  </soap:Body>
</soap:Envelope>`;

      return res.status(200).send(responseXml);
    }

    // Unknown operation
    return res.status(400).send(buildSoapFault('Client', `Unsupported SOAP operation: ${operation}`));

  } catch (error) {
    console.error('SOAP processing error:', error);
    return res.status(500).send(buildSoapFault('Server', 'Internal SOAP service error', error.message));
  }
};

module.exports = {
  handleSoapRequest,
  getWSDL
};
