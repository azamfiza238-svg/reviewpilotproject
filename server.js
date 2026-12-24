const express = require('express');
const dotenv = require('dotenv');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./config/swagger');
const { isDbConnected } = require('./config/db');
const connectDB = require('./config/db');
const errorHandler = require('./middleware/errorHandler');

// Load environment variables FIRST (before anything else)
dotenv.config();
const { validateEnv } = require('./config/env');
validateEnv();

// Import all Models (so Mongoose registers them)
require('./models/User');
require('./models/GoogleConnection');
require('./models/GoogleOAuthState');
require('./models/Business');
require('./models/ResponseSetting');
require('./models/Review');
require('./models/AiGenerationLog');
require('./models/Notification');
require('./models/AnalyticsSnapshot');
require('./models/WebhookEvent');
require('./models/WebhookSubscription');
require('./models/AuditLog');

// Connect to MongoDB Atlas
connectDB();

const app = express();

// ─── Core Middleware ───────────────────────────────────────────────────────────
app.use(helmet());                         // Security headers (OWASP)
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:3000')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error('Origin is not allowed by CORS'));
  },
  credentials: true
}));
app.use(cookieParser());                   // Parse Cookie header into req.cookies
app.use(express.text({ type: ['text/xml', 'application/soap+xml', 'application/xml'] })); // Parse raw XML bodies for SOAP
app.use(express.json());                   // Parse JSON request bodies
app.use(express.urlencoded({ extended: true })); // Parse form data
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));                  // Log requests in dev mode
}

// Assignment 1 & 2 Middlewares: Idempotency & Rate Limiting
const { requireIdempotency } = require('./middleware/idempotency');
const { apiRateLimiter, authRateLimiter } = require('./middleware/rateLimiter');

app.use(requireIdempotency);               // Idempotency-Key support to prevent duplicate orders/requests
app.use('/api/', apiRateLimiter);           // Global API Rate Limiter
app.use('/api/auth/login', authRateLimiter); // Strict brute-force protection on login

// ─── API Routes ───────────────────────────────────────────────────────────────
app.use('/api/auth',          require('./routes/authRoutes'));
app.use('/api/businesses',    require('./routes/businessRoutes'));
app.use('/api/reviews',       require('./routes/reviewRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));
app.use('/api/analytics',     require('./routes/analyticsRoutes'));
app.use('/api/audit-logs',    require('./routes/auditLogRoutes'));

// Assignment 1 & 2 Specific Routes: GraphQL, JSON-RPC, Real-Time SSE, Webhooks, SOAP
app.use('/api/graphql',       require('./routes/graphqlRoutes'));
app.use('/api/rpc',           require('./routes/rpcRoutes'));
app.use('/api/realtime',      require('./routes/realtimeRoutes'));
app.use('/api/webhooks',      require('./routes/webhookRoutes'));
app.use('/api/soap',          require('./routes/soapRoutes'));

// ─── Swagger / OpenAPI Documentation ──────────────────────────────────────────
app.get('/api/docs.json', (req, res) => {
  res.json(swaggerSpec);
});
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, { explorer: true }));

// ─── Health Check ─────────────────────────────────────────────────────────────
app.get('/', (req, res) => {
  res.json({
    success: true,
    message: '🚀 ReviewPilot API is running!',
    version: '2.0.0',
    status: 'healthy',
    dbStatus: isDbConnected() ? 'connected' : 'connecting_or_whitelist_pending',
    services: {
      aiEngine: 'Google Gemini Pro / Flash + Smart Context Generator',
      realtimeSync: 'Server-Sent Events Active',
      securityLayer: 'Helmet + RateLimiter + HttpOnly Cookies + Anti-IDOR',
      enterpriseBus: 'SOAP 1.1 + WSDL + Webhook Dispatcher'
    },
    endpoints: {
      auth:          '/api/auth',
      businesses:    '/api/businesses',
      reviews:       '/api/reviews',
      notifications: '/api/notifications',
      analytics:     '/api/analytics',
      auditLogs:     '/api/audit-logs',
      graphql:       '/api/graphql',
      rpc:           '/api/rpc',
      realtime:      '/api/realtime/stream',
      webhooks:      '/api/webhooks',
      soap:          '/api/soap'
    }
  });
});

// ─── 404 Handler ──────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found` });
});

// ─── Global Error Handler (must be last) ──────────────────────────────────────
app.use(errorHandler);

// ─── Start Server ─────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n✅ Server running in ${process.env.NODE_ENV} mode on port ${PORT}`);
    console.log(`📡 Health check: http://localhost:${PORT}/`);
    console.log(`🔐 Auth API:     http://localhost:${PORT}/api/auth`);
  });
}

module.exports = app;