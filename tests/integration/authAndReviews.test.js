const dotenv = require('dotenv');
dotenv.config();

// Point integration tests to an isolated test database so production data is untouched
if (process.env.MONGO_URI && process.env.MONGO_URI.includes('ReviewPilotDB')) {
  process.env.MONGO_URI = process.env.MONGO_URI.replace('ReviewPilotDB', 'ReviewPilotTestDB');
}

const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../../server');

// Prevent slow external SMTP/Ethereal DNS lookups during API integration tests
jest.mock('../../services/emailService', () => ({
  sendWelcomeAndVerificationEmail: jest.fn().mockResolvedValue({ sent: true, mocked: true }),
  sendPasswordResetEmail: jest.fn().mockResolvedValue({ sent: true, mocked: true }),
  sendVerificationEmail: jest.fn().mockResolvedValue({ sent: true, mocked: true }),
  sendGoogleBusinessConnectedEmail: jest.fn().mockResolvedValue({ sent: true, mocked: true }),
  sendGoogleBusinessDisconnectedEmail: jest.fn().mockResolvedValue({ sent: true, mocked: true }),
  sendEmail: jest.fn().mockResolvedValue({ sent: true, mocked: true })
}));

describe('ReviewPilot API — Integration Tests', () => {
  const uniqueSuffix = Date.now();
  const userAEmail = `integ_a_${uniqueSuffix}@example.com`;
  const userBEmail = `integ_b_${uniqueSuffix}@example.com`;
  const password = 'Password123!';

  let agentA;
  let agentB;
  let userAId;
  let businessId;
  const businessIds = [];
  let reviewId;

  beforeAll(async () => {
    const deadline = Date.now() + 25000;
    while (mongoose.connection.readyState !== 1) {
      if (Date.now() > deadline) {
        throw new Error('Timed out waiting for MongoDB connection in integration tests');
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    agentA = request.agent(app);
    agentB = request.agent(app);
  }, 30000);

  afterAll(async () => {
    try {
      const Business = mongoose.model('Business');
      const Review = mongoose.model('Review');
      const User = mongoose.model('User');
      const AuditLog = mongoose.model('AuditLog');
      const Notification = mongoose.model('Notification');
      const ResponseSetting = mongoose.model('ResponseSetting');

      if (businessIds.length) {
        await Promise.all([
          Review.deleteMany({ businessId: { $in: businessIds } }),
          ResponseSetting.deleteMany({ businessId: { $in: businessIds } }),
          Business.deleteMany({ _id: { $in: businessIds } })
        ]);
      }
      const testUsers = await User.find({ email: { $in: [userAEmail, userBEmail] } }).select('_id');
      const userIds = testUsers.map(u => u._id);
      if (userIds.length) {
        await Promise.all([
          AuditLog.deleteMany({ userId: { $in: userIds } }),
          Notification.deleteMany({ userId: { $in: userIds } }),
          User.deleteMany({ _id: { $in: userIds } })
        ]);
      }
    } finally {
      await mongoose.connection.close();
    }
  }, 60000);

  test('GET / returns healthy API status and /api/docs.json serves OpenAPI spec', async () => {
    const res = await request(app).get('/');
    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.dbStatus).toBe('connected');

    const docsRes = await request(app).get('/api/docs.json');
    expect(docsRes.statusCode).toBe(200);
    expect(docsRes.body.openapi).toBe('3.0.3');
  });

  test('Realtime SSE management endpoints require authentication', async () => {
    const statsRes = await request(app).get('/api/realtime/stats');
    expect(statsRes.statusCode).toBe(401);
  });

  test('Auth flow: register -> login -> getMe -> reject unauthenticated', async () => {
    // 1. Unauthenticated /me is rejected
    const unauthRes = await request(app).get('/api/auth/me');
    expect(unauthRes.statusCode).toBe(401);

    // 2. Register User A
    const regRes = await agentA.post('/api/auth/register').send({
      name: 'Integration User A',
      email: userAEmail,
      password
    });
    expect(regRes.statusCode).toBe(201);
    expect(regRes.body.success).toBe(true);
    expect(regRes.headers['set-cookie']).toBeDefined();
    userAId = regRes.body.data._id;

    // 3. Wrong password returns 401
    const badLogin = await request(app).post('/api/auth/login').send({
      email: userAEmail,
      password: 'WrongPassword!'
    });
    expect(badLogin.statusCode).toBe(401);

    // 4. Valid login succeeds
    const loginRes = await agentA.post('/api/auth/login').send({
      email: userAEmail,
      password
    });
    expect(loginRes.statusCode).toBe(200);

    // 5. Authenticated /me succeeds
    const meRes = await agentA.get('/api/auth/me');
    expect(meRes.statusCode).toBe(200);
    expect(meRes.body.data.email).toBe(userAEmail);
  });

  test('Review lifecycle: create -> enforce approval before send -> edit -> approve -> send -> anti-IDOR -> delete', async () => {
    const Business = mongoose.model('Business');
    const businessRes = await agentA.post('/api/businesses').send({
      userId: new mongoose.Types.ObjectId().toString(),
      businessName: `Integration Cafe ${uniqueSuffix}`,
      category: 'Cafe',
      address: '123 Integration Street'
    });
    expect(businessRes.statusCode).toBe(201);
    businessId = businessRes.body.data._id;
    businessIds.push(new mongoose.Types.ObjectId(businessId));
    const savedBusiness = await Business.findById(businessId);
    expect(savedBusiness.userId.toString()).toBe(userAId.toString());

    // 1. Create review
    const createRes = await agentA.post('/api/reviews').send({
      businessId: businessId.toString(),
      authorName: 'Test Customer',
      rating: 5,
      comment: 'Fantastic coffee and quick service!'
    });
    expect(createRes.statusCode).toBe(201);
    expect(createRes.body.data.sentiment).toBe('positive');
    expect(createRes.body.data.replyStatus).toBe('pending');
    reviewId = createRes.body.data._id;

    const demoRouteRes = await agentA.post(`/api/businesses/${businessId}/demo-review`);
    expect(demoRouteRes.statusCode).toBe(404);
    expect(await mongoose.model('Review').countDocuments({ businessId })).toBe(1);

    // 2. Sending before approval must fail with 400
    const prematureSend = await agentA.patch(`/api/reviews/${reviewId}/send`);
    expect(prematureSend.statusCode).toBe(400);

    // 3. Edit reply draft
    const editRes = await agentA.patch(`/api/reviews/${reviewId}/edit-reply`).send({
      editedReplyText: 'Thank you so much for visiting us!'
    });
    expect(editRes.statusCode).toBe(200);
    expect(editRes.body.data.replyStatus).toBe('edited');

    // 4. Approve reply
    const approveRes = await agentA.patch(`/api/reviews/${reviewId}/approve`);
    expect(approveRes.statusCode).toBe(200);
    expect(approveRes.body.data.replyStatus).toBe('approved');

    // 5. Publish/Send approved reply without a connected Google Business Profile returns 409
    const sendRes = await agentA.patch(`/api/reviews/${reviewId}/send`);
    expect(sendRes.statusCode).toBe(409);
    expect(sendRes.body.message).toMatch(/not linked to a Google Business Profile review/i);

    // 6. Anti-IDOR: User B cannot read User A's review
    await agentB.post('/api/auth/register').send({
      name: 'Integration User B',
      email: userBEmail,
      password
    });
    const idorRes = await agentB.get(`/api/reviews/${reviewId}`);
    expect(idorRes.statusCode).toBe(403);

    // 7. Delete review as User A
    const delRes = await agentA.delete(`/api/reviews/${reviewId}`);
    expect(delRes.statusCode).toBe(200);
  });

  test('Validation & Edge Cases: invalid review payload, invalid Mongo ID, and 404 route', async () => {
    // Missing required fields & out-of-range rating -> 400 validation error
    const invalidReview = await agentA.post('/api/reviews').send({
      businessId: businessId.toString(),
      authorName: '',
      rating: 9
    });
    expect(invalidReview.statusCode).toBe(400);
    expect(invalidReview.body.success).toBe(false);

    const sampleReview = await agentA.post('/api/reviews').send({
      businessId: businessId.toString(),
      rating: 5,
      source: 'sample'
    });
    expect(sampleReview.statusCode).toBe(400);

    // Malformed MongoDB ObjectId -> 400
    const badIdRes = await agentA.get('/api/reviews/not-a-valid-id');
    expect(badIdRes.statusCode).toBe(400);

    // Unknown API endpoint -> 404
    const notFoundRes = await agentA.get('/api/non-existent-endpoint');
    expect(notFoundRes.statusCode).toBe(404);
    expect(notFoundRes.body.success).toBe(false);

    const broadcastRes = await agentA.post('/api/realtime/broadcast').send({
      eventType: 'review.created',
      payload: { reviewId: 'simulated' }
    });
    expect(broadcastRes.statusCode).toBe(404);
  });

  test('Database review fetch is business-specific and rejects unowned businesses', async () => {
    const Business = mongoose.model('Business');
    const Review = mongoose.model('Review');
    const User = mongoose.model('User');
    const userB = await User.findOne({ email: userBEmail });
    const selectedBusiness = await Business.create({
      userId: userAId,
      businessName: `Selected Business ${uniqueSuffix}`
    });
    const otherBusiness = await Business.create({
      userId: userAId,
      businessName: `Other Business ${uniqueSuffix}`
    });
    const emptyBusiness = await Business.create({
      userId: userAId,
      businessName: `Empty Business ${uniqueSuffix}`
    });
    const foreignBusiness = await Business.create({
      userId: userB._id,
      businessName: `Foreign Business ${uniqueSuffix}`
    });
    businessIds.push(selectedBusiness._id, otherBusiness._id, emptyBusiness._id, foreignBusiness._id);

    const selectedReview = await Review.create({
      businessId: selectedBusiness._id,
      reviewId: `selected_${uniqueSuffix}`,
      authorName: 'Selected Customer',
      comment: 'Stored review for the selected business',
      rating: 5,
      source: 'manual'
    });
    await Review.create({
      businessId: otherBusiness._id,
      reviewId: `other_${uniqueSuffix}`,
      authorName: 'Other Customer',
      comment: 'Stored review for a different business',
      rating: 4,
      source: 'manual'
    });

    const selectedRes = await agentA.get(`/api/reviews?businessId=${selectedBusiness._id}`);
    expect(selectedRes.statusCode).toBe(200);
    expect(selectedRes.body.data.map(review => review._id)).toEqual([selectedReview._id.toString()]);
    expect(selectedRes.body.data[0].customerName).toBe('Selected Customer');
    expect(selectedRes.body.data[0].reviewText).toBe('Stored review for the selected business');

    const emptyRes = await agentA.get(`/api/reviews?businessId=${emptyBusiness._id}`);
    expect(emptyRes.statusCode).toBe(200);
    expect(emptyRes.body.data).toEqual([]);
    expect(emptyRes.body.pagination.total).toBe(0);

    const foreignRes = await agentA.get(`/api/reviews?businessId=${foreignBusiness._id}`);
    expect(foreignRes.statusCode).toBe(404);
  });

  test('Businesses, Analytics & Notifications integration flow', async () => {
    // 1. List businesses for User A
    const bizRes = await agentA.get('/api/businesses');
    expect(bizRes.statusCode).toBe(200);
    expect(bizRes.body.success).toBe(true);
    expect(Array.isArray(bizRes.body.data)).toBe(true);
    expect(bizRes.body.data.find(business => business._id === businessId.toString())
      .reviewStats.totalReviews).toBe(0);

    // 2. Fetch analytics overview for User A
    const analyticsOverview = await agentA.get('/api/analytics');
    expect(analyticsOverview.statusCode).toBe(200);
    expect(analyticsOverview.body.success).toBe(true);
    expect(analyticsOverview.body.data.sampleReviewCount).toBeUndefined();

    // 3. Fetch business-specific analytics
    const bizAnalytics = await agentA.get(`/api/analytics/${businessId}`);
    expect(bizAnalytics.statusCode).toBe(200);
    expect(bizAnalytics.body.success).toBe(true);
    expect(bizAnalytics.body.data.current.sampleReviewCount).toBeUndefined();

    // 4. Create notification, list notifications, mark as read, and delete
    const createNotif = await agentA.post('/api/notifications').send({
      title: 'Integration Test Alert',
      message: 'New 5-star review received',
      type: 'new_review'
    });
    expect(createNotif.statusCode).toBe(201);
    const notifId = createNotif.body.data._id;

    const listNotif = await agentA.get('/api/notifications');
    expect(listNotif.statusCode).toBe(200);
    expect(listNotif.body.data.some((n) => n._id === notifId)).toBe(true);

    const readNotif = await agentA.patch(`/api/notifications/${notifId}/read`);
    expect(readNotif.statusCode).toBe(200);

    const delNotif = await agentA.delete(`/api/notifications/${notifId}`);
    expect(delNotif.statusCode).toBe(200);
  }, 45000);

  test('Google Business Profile: setup status, OAuth URL, denied callback, and disconnect email', async () => {
    const emailService = require('../../services/emailService');
    const GoogleConnection = mongoose.model('GoogleConnection');

    // 1. Setup status returns ready boolean
    const setupRes = await agentA.get('/api/businesses/google/setup-status');
    expect(setupRes.statusCode).toBe(200);
    expect(typeof setupRes.body.data.ready).toBe('boolean');

    // 2. OAuth connect generates Google authorization URL when configured
    if (setupRes.body.data.ready) {
      const connectRes = await agentA.post('/api/businesses/google/connect');
      expect(connectRes.statusCode).toBe(200);
      expect(connectRes.body.data.authorizationUrl).toContain('https://accounts.google.com/o/oauth2/v2/auth');
    }

    // 3. Denied OAuth callback redirects with googleConnection=denied
    const oauthStateDoc = await mongoose.model('GoogleOAuthState').findOne({ userId: userAId }).sort({ createdAt: -1 });
    if (oauthStateDoc) {
      const deniedRes = await request(app).get('/api/businesses/google/callback?error=access_denied&state=invalid_or_missing');
      expect(deniedRes.statusCode).toBe(302);
    }

    // 4. Account-level disconnect revokes local connection and sends disconnection email
    await GoogleConnection.create({
      userId: userAId,
      googleAccountId: 'accounts/test-123',
      googleAccountNames: ['accounts/test-123'],
      accessToken: 'enc_access',
      refreshToken: 'enc_refresh',
      status: 'active'
    });

    const disconnectRes = await agentA.post('/api/businesses/google/disconnect');
    expect(disconnectRes.statusCode).toBe(200);
    expect(disconnectRes.body.success).toBe(true);
    expect(emailService.sendGoogleBusinessDisconnectedEmail).toHaveBeenCalledWith(
      expect.objectContaining({ to: userAEmail })
    );

    const updatedConn = await GoogleConnection.findOne({ userId: userAId });
    expect(updatedConn.status).toBe('revoked');
    await GoogleConnection.deleteMany({ userId: userAId });
  }, 45000);

  test('Fetch Reviews by business name or Google Business Profile URL: isolation, idempotency, and invalid input', async () => {
    const Business = mongoose.model('Business');
    const Review = mongoose.model('Review');
    const ResponseSetting = mongoose.model('ResponseSetting');

    // 1. Invalid inputs return 400 with friendly message
    const emptyRes = await agentA.post('/api/businesses/fetch-reviews').send({ businessInput: '' });
    expect(emptyRes.statusCode).toBe(400);
    expect(emptyRes.body.success).toBe(false);

    const badUrlRes = await agentA.post('/api/businesses/fetch-reviews').send({ businessInput: 'https://invalid url' });
    expect(badUrlRes.statusCode).toBe(400);
    expect(badUrlRes.body.success).toBe(false);

    // 2. Business with no existing reviews (by name) -> creates business + clearly labelled sample reviews
    const biz1Name = `Skyline Espresso ${uniqueSuffix}`;
    const firstFetch = await agentA.post('/api/businesses/fetch-reviews').send({ businessInput: biz1Name });
    expect(firstFetch.statusCode).toBe(201);
    expect(firstFetch.body.createdBusiness).toBe(true);
    expect(firstFetch.body.isSampleDataset).toBe(true);
    expect(firstFetch.body.data.business.businessName).toBe(biz1Name);
    expect(firstFetch.body.data.reviews.length).toBe(4);
    expect(firstFetch.body.data.reviews.every(r => r.source === 'sample')).toBe(true);
    const biz1Id = firstFetch.body.data.business._id;

    // 3. Repeated Fetch Reviews click -> matches existing business, creates NO duplicates
    const repeatFetch = await agentA.post('/api/businesses/fetch-reviews').send({ businessInput: `  ${biz1Name.toLowerCase()}  ` });
    expect(repeatFetch.statusCode).toBe(200);
    expect(repeatFetch.body.createdBusiness).toBe(false);
    expect(repeatFetch.body.data.business._id).toBe(biz1Id);
    expect(repeatFetch.body.data.reviews.length).toBe(4);

    // 4. Second business via Google Business Profile URL -> strict isolation (only its own reviews)
    const gbpUrl = `https://www.google.com/maps/place/Luna+Bakery/?placeid=ChIJUnique_${uniqueSuffix}`;
    const secondFetch = await agentA.post('/api/businesses/fetch-reviews').send({ businessInput: gbpUrl });
    expect(secondFetch.statusCode).toBe(201);
    expect(secondFetch.body.data.business.businessName).toBe('Luna Bakery');
    expect(secondFetch.body.data.business.googlePlaceId).toBe(`ChIJUnique_${uniqueSuffix}`);
    const biz2Id = secondFetch.body.data.business._id;
    expect(biz2Id).not.toBe(biz1Id);
    expect(secondFetch.body.data.reviews.every(r => r.businessId === biz2Id)).toBe(true);

    // 5. Sync endpoint works without any Google OAuth connection
    const syncNoOAuth = await agentA.post(`/api/businesses/${biz1Id}/sync-reviews`);
    expect(syncNoOAuth.statusCode).toBe(200);
    expect(syncNoOAuth.body.success).toBe(true);
    expect(syncNoOAuth.body.isLiveGoogleSync).toBe(false);
    expect(syncNoOAuth.body.data.length).toBe(4);

    // Cleanup created test businesses & reviews
    await Promise.all([
      Review.deleteMany({ businessId: { $in: [biz1Id, biz2Id] } }),
      ResponseSetting.deleteMany({ businessId: { $in: [biz1Id, biz2Id] } }),
      Business.deleteMany({ _id: { $in: [biz1Id, biz2Id] } })
    ]);
  }, 45000);
});
