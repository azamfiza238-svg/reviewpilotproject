const mongoose = require('mongoose');
const crypto = require('crypto');
const Business = mongoose.model('Business');
const ResponseSetting = mongoose.model('ResponseSetting');
const GoogleConnection = mongoose.model('GoogleConnection');
const GoogleOAuthState = mongoose.model('GoogleOAuthState');
const Review = mongoose.model('Review');
const Notification = mongoose.model('Notification');
const AuditLog = mongoose.model('AuditLog');
const AiGenerationLog = mongoose.model('AiGenerationLog');
const { generateAIReply } = require('../services/aiService');
const { isDbConnected } = require('../config/db');
const {
  parseBusinessInput,
  ensureStoredReviewsForBusiness,
  escapeRegex
} = require('../utils/businessReviewMatcher');
const {
  sendGoogleBusinessConnectedEmail,
  sendGoogleBusinessDisconnectedEmail
} = require('../services/emailService');
const { logWebhookEvent } = require('../utils/webhook');
const {
  getConfigurationStatus,
  getConfig,
  encryptToken,
  decryptToken,
  getAuthorizationUrl,
  exchangeAuthorizationCode,
  revokeToken,
  clearGoogleCache,
  listAccounts,
  listLocations,
  listReviews
} = require('../services/googleBusinessProfile');
const { broadcastRealtimeEvent } = require('../services/realtimeService');

// @desc    Get all businesses for the logged-in user
// @route   GET /api/businesses
// @access  Private
const getBusinesses = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const filter = { userId: req.user._id };
    if (req.query.status) filter.status = req.query.status;

    const [businesses, total, activeGoogleConn] = await Promise.all([
      Business.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Business.countDocuments(filter),
      GoogleConnection.findOne({
        userId: req.user._id,
        status: 'active',
        googleAccountNames: { $exists: true, $ne: [] }
      }).select('googleAccountId status connectedAt')
    ]);

    // Attach review counts and average rating to each business for convenient display
    const businessIds = businesses.map(b => b._id);
    const reviewStats = await Review.aggregate([
      { $match: { businessId: { $in: businessIds } } },
      {
        $group: {
          _id: '$businessId',
          totalReviews: { $sum: 1 },
          avgRating: { $avg: '$rating' },
          pendingCount: {
            $sum: { $cond: [{ $eq: ['$replyStatus', 'pending'] }, 1, 0] }
          }
        }
      }
    ]);

    const statsMap = {};
    reviewStats.forEach(s => {
      statsMap[s._id.toString()] = {
        totalReviews: s.totalReviews,
        avgRating: Math.round(s.avgRating * 10) / 10,
        pendingCount: s.pendingCount
      };
    });

    const hasActiveGoogleAccount = Boolean(activeGoogleConn);
    const enrichedBusinesses = businesses.map(b => {
      const stats = statsMap[b._id.toString()] || {
        totalReviews: 0,
        avgRating: 0,
        pendingCount: 0
      };
      return {
        ...b.toObject(),
        googleAccountConnected: hasActiveGoogleAccount,
        googleConnected: hasActiveGoogleAccount && Boolean(b.googleLocationName),
        reviewStats: stats
      };
    });

    res.json({
      success: true,
      googleAccountConnected: hasActiveGoogleAccount,
      data: enrichedBusinesses,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get a single business by ID
// @route   GET /api/businesses/:id
// @access  Private
const getBusiness = async (req, res, next) => {
  try {
    const business = await Business.findOne({ _id: req.params.id, userId: req.user._id });
    if (!business) {
      return res.status(404).json({ success: false, message: 'Business not found' });
    }

    const [reviewStats, settings, googleConn] = await Promise.all([
      Review.aggregate([
        { $match: { businessId: business._id } },
        {
          $group: {
            _id: null,
            totalReviews: { $sum: 1 },
            avgRating: { $avg: '$rating' },
            pendingCount: { $sum: { $cond: [{ $eq: ['$replyStatus', 'pending'] }, 1, 0] } }
          }
        }
      ]),
      ResponseSetting.findOne({ businessId: business._id }),
      GoogleConnection.findOne({
        userId: req.user._id,
        status: 'active',
        googleAccountNames: { $exists: true, $ne: [] }
      })
    ]);

    res.json({
      success: true,
      data: {
        ...business.toObject(),
        reviewStats: reviewStats[0] || { totalReviews: 0, avgRating: 0, pendingCount: 0 },
        settings: settings || null,
        googleConnected: !!googleConn
      }
    });
  } catch (error) {
    next(error);
  }
};

const createDefaultResponseSetting = (business) => ResponseSetting.create({
  businessId: business._id,
  tone: 'professional',
  aiModel: 'gemini-3.5-flash-lite',
  autoReplyEnabled: false,
  language: 'en',
  maxReplyLength: 300,
  customInstructions: `Thank them on behalf of ${business.businessName}.`
});

const createGoogleBusinessRecord = async (req, data) => {
  const business = await Business.create({ ...data, userId: req.user._id });
  await createDefaultResponseSetting(business);
  await AuditLog.create({
    userId: req.user._id,
    action: 'business.import_google_location',
    resource: 'Business',
    resourceId: business._id,
    ipAddress: req.ip
  });
  await logWebhookEvent('business.created', {
    businessId: business._id,
    businessName: business.businessName,
    userId: req.user._id
  }, 'google');
  return business;
};

// @desc    Create a manually entered business profile
// @route   POST /api/businesses
// @access  Private
const createBusiness = async (req, res, next) => {
  try {
    const { businessName, category, address, phone, website } = req.body;
    const business = await Business.create({
      businessName,
      category,
      address,
      phone,
      website,
      userId: req.user._id
    });

    await createDefaultResponseSetting(business);
    await AuditLog.create({
      userId: req.user._id,
      action: 'business.create',
      resource: 'Business',
      resourceId: business._id,
      ipAddress: req.ip
    });
    await logWebhookEvent('business.created', {
      businessId: business._id,
      businessName: business.businessName,
      userId: req.user._id
    });

    res.status(201).json({ success: true, data: business });
  } catch (error) {
    next(error);
  }
};

// @desc    Update a business
// @route   PUT /api/businesses/:id
// @access  Private
const updateBusiness = async (req, res, next) => {
  try {
    const editableFields = ['businessName', 'category', 'address', 'phone', 'website', 'status'];
    const updateData = Object.fromEntries(
      editableFields
        .filter(field => Object.prototype.hasOwnProperty.call(req.body, field))
        .map(field => [field, req.body[field]])
    );

    const business = await Business.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      updateData,
      { new: true, runValidators: true }
    );

    if (!business) {
      return res.status(404).json({ success: false, message: 'Business not found' });
    }

    await AuditLog.create({
      userId: req.user._id,
      action: 'business.update',
      resource: 'Business',
      resourceId: business._id,
      ipAddress: req.ip
    });

    await logWebhookEvent('business.updated', {
      businessId: business._id,
      businessName: business.businessName
    });

    res.json({ success: true, data: business });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete a business and its associated data
// @route   DELETE /api/businesses/:id
// @access  Private
const deleteBusiness = async (req, res, next) => {
  try {
    const business = await Business.findOneAndDelete({ _id: req.params.id, userId: req.user._id });

    if (!business) {
      return res.status(404).json({ success: false, message: 'Business not found' });
    }

    // Cascade delete associated reviews, response settings, and generation logs
    await Promise.all([
      Review.deleteMany({ businessId: req.params.id }),
      ResponseSetting.deleteMany({ businessId: req.params.id }),
      AiGenerationLog.deleteMany({ businessId: req.params.id })
    ]);

    await AuditLog.create({
      userId: req.user._id,
      action: 'business.delete',
      resource: 'Business',
      resourceId: business._id,
      ipAddress: req.ip
    });

    res.json({ success: true, message: 'Business and all associated records deleted successfully' });
  } catch (error) {
    next(error);
  }
};

// @desc    Get AI response settings for a business
// @route   GET /api/businesses/:id/settings
// @access  Private
const getBusinessSettings = async (req, res, next) => {
  try {
    const business = await Business.findOne({ _id: req.params.id, userId: req.user._id });
    if (!business) {
      return res.status(404).json({ success: false, message: 'Business not found' });
    }

    let settings = await ResponseSetting.findOne({ businessId: req.params.id });
    if (!settings) {
      settings = await ResponseSetting.create({
        businessId: business._id,
        tone: 'professional',
        aiModel: 'gemini-3.5-flash-lite',
        autoReplyEnabled: false,
        language: 'en',
        maxReplyLength: 300,
        customInstructions: `Thank them on behalf of ${business.businessName}.`
      });
    }

    res.json({ success: true, data: settings });
  } catch (error) {
    next(error);
  }
};

// @desc    Update AI response settings for a business
// @route   PUT /api/businesses/:id/settings
// @access  Private
const updateBusinessSettings = async (req, res, next) => {
  try {
    const business = await Business.findOne({ _id: req.params.id, userId: req.user._id });
    if (!business) {
      return res.status(404).json({ success: false, message: 'Business not found' });
    }

    const allowedUpdates = ['tone', 'aiModel', 'autoReplyEnabled', 'customInstructions', 'language', 'maxReplyLength'];
    const updatePayload = {};
    for (const key of allowedUpdates) {
      if (req.body[key] !== undefined) updatePayload[key] = req.body[key];
    }

    const settings = await ResponseSetting.findOneAndUpdate(
      { businessId: req.params.id },
      updatePayload,
      { new: true, upsert: true, runValidators: true }
    );

    await AuditLog.create({
      userId: req.user._id,
      action: 'business.update_settings',
      resource: 'ResponseSetting',
      resourceId: settings._id,
      ipAddress: req.ip
    });

    res.json({ success: true, message: 'AI response settings saved', data: settings });
  } catch (error) {
    next(error);
  }
};

const googleRedirect = (res, result, openImport = false) => {
  const clientUrl = (process.env.CLIENT_URL || 'http://localhost:3000').split(',')[0].trim();
  const query = new URLSearchParams({ googleConnection: result });
  if (openImport) query.set('addLocation', '1');
  res.redirect(`${clientUrl}/businesses?${query}`);
};

const getGoogleStatus = async (req, res, next) => {
  try {
    const business = await Business.findOne({ _id: req.params.id, userId: req.user._id });
    if (!business) return res.status(404).json({ success: false, message: 'Business not found' });
    const connection = await GoogleConnection.findOne({ userId: req.user._id, status: 'active' });
    const connected = !!connection && connection.googleAccountNames?.length > 0;
    res.json({
      success: true,
      data: {
        connected,
        googleAccountId: connected ? connection.googleAccountId : null,
        googlePlaceId: business.googlePlaceId || null,
        locationLinked: !!business.googleLocationName,
        locationName: business.googleLocationTitle || null,
        lastSyncedAt: business.googleLastSyncedAt || null,
        status: connected ? connection.status : 'disconnected'
      }
    });
  } catch (error) {
    next(error);
  }
};

const createGoogleAuthorizationUrl = async (userId, businessId) => {
  getConfig();
  const state = crypto.randomBytes(32).toString('hex');
  await GoogleOAuthState.create({
    stateHash: crypto.createHash('sha256').update(state).digest('hex'),
    userId,
    businessId,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000)
  });
  return getAuthorizationUrl(state);
};

const connectGoogle = async (req, res, next) => {
  try {
    const business = await Business.findOne({ _id: req.params.id, userId: req.user._id });
    if (!business) return res.status(404).json({ success: false, message: 'Business not found' });
    const authorizationUrl = await createGoogleAuthorizationUrl(req.user._id, business._id);
    res.json({ success: true, data: { authorizationUrl } });
  } catch (error) {
    next(error);
  }
};

const connectGoogleAccount = async (req, res, next) => {
  try {
    const authorizationUrl = await createGoogleAuthorizationUrl(req.user._id);
    res.json({ success: true, data: { authorizationUrl } });
  } catch (error) {
    next(error);
  }
};

const getGoogleSetupStatus = (req, res) => {
  res.json({ success: true, data: { ready: getConfigurationStatus().ready } });
};

const googleOAuthCallback = async (req, res) => {
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  if (!state || state.length > 256) return googleRedirect(res, 'error');
  const stateHash = crypto.createHash('sha256').update(state).digest('hex');
  const oauthState = await GoogleOAuthState.findOneAndDelete({
    stateHash,
    expiresAt: { $gt: new Date() }
  });
  if (!oauthState) {
    return googleRedirect(res, 'error');
  }
  if (req.query.error === 'access_denied') {
    return googleRedirect(res, 'denied', !oauthState.businessId);
  }
  if (req.query.error || typeof req.query.code !== 'string') {
    return googleRedirect(res, 'error', !oauthState.businessId);
  }

  try {
    const tokenData = await exchangeAuthorizationCode(req.query.code);
    const accounts = await listAccounts({
      userId: oauthState.userId,
      accessToken: encryptToken(tokenData.access_token),
      refreshToken: encryptToken(tokenData.refresh_token || 'temporary'),
      tokenExpiry: new Date(Date.now() + (tokenData.expires_in || 3600) * 1000),
      save: async () => {}
    });
    if (accounts.length === 0) {
      return googleRedirect(res, 'no-accounts', !oauthState.businessId);
    }

    const existing = await GoogleConnection.findOne({ userId: oauthState.userId })
      .select('+refreshToken');
    const refreshToken = tokenData.refresh_token ||
      (existing?.googleAccountNames?.length && existing.refreshToken
        ? decryptToken(existing.refreshToken)
        : null);
    if (!refreshToken) return googleRedirect(res, 'missing-refresh-token', !oauthState.businessId);

    await GoogleConnection.findOneAndUpdate(
      { userId: oauthState.userId },
      {
        userId: oauthState.userId,
        googleAccountId: accounts[0].name,
        googleAccountNames: accounts.map(account => account.name),
        googleAccountsFetchedAt: new Date(),
        accessToken: encryptToken(tokenData.access_token),
        refreshToken: encryptToken(refreshToken),
        tokenExpiry: new Date(Date.now() + (tokenData.expires_in || 3600) * 1000),
        connectedAt: new Date(),
        scopes: tokenData.scope ? tokenData.scope.split(' ') : [],
        status: 'active'
      },
      { upsert: true, new: true, runValidators: true }
    );
    clearGoogleCache(oauthState.userId);
    await AuditLog.create({
      userId: oauthState.userId,
      action: 'business.google_connect',
      resource: 'GoogleConnection',
      resourceId: oauthState.businessId,
      ipAddress: req.ip
    });
    mongoose.model('User').findById(oauthState.userId).select('name email')
      .then(user => {
        if (!user?.email) throw new Error('Connected user has no email address.');
        return sendGoogleBusinessConnectedEmail({ to: user.email, name: user.name });
      })
      .then(result => {
        if (!result.sent) {
          console.warn('[Google OAuth] Connection email was not sent:', result.reason || result.error);
        }
      })
      .catch(error => {
        console.error('[Google OAuth] Could not send connection email:', error.message);
      });
    return googleRedirect(res, 'connected', !oauthState.businessId);
  } catch (error) {
    console.error('Google Business Profile OAuth callback failed:', error.message);
    const reason = error.statusCode === 403 ? 'api-access-denied' : 'error';
    return googleRedirect(res, reason, !oauthState.businessId);
  }
};

const getOwnedGoogleConnection = async (userId) =>
  GoogleConnection.findOne({
    userId,
    status: 'active',
    googleAccountNames: { $exists: true, $ne: [] }
  }).select('+accessToken +refreshToken');

const getGoogleLocations = async (req, res, next) => {
  try {
    const business = await Business.findOne({ _id: req.params.id, userId: req.user._id });
    if (!business) return res.status(404).json({ success: false, message: 'Business not found' });
    const connection = await getOwnedGoogleConnection(req.user._id);
    if (!connection) return res.status(409).json({ success: false, message: 'Connect a Google account first.' });
    const locations = await listLocations(connection);
    res.json({
      success: true,
      data: locations.map(location => ({
        name: location.name,
        title: location.title,
        accountName: location.accountName,
        address: location.storefrontAddress?.addressLines?.join(', ') || '',
        placeId: location.metadata?.placeId || ''
      }))
    });
  } catch (error) {
    next(error);
  }
};

const getAvailableGoogleLocations = async (req, res, next) => {
  try {
    const connection = await getOwnedGoogleConnection(req.user._id);
    if (!connection) return res.status(409).json({ success: false, message: 'Connect a Google account first.' });
    const locations = await listLocations(connection);
    res.json({
      success: true,
      data: locations.map(location => ({
        name: location.name,
        title: location.title,
        accountName: location.accountName,
        address: [
          ...(location.storefrontAddress?.addressLines || []),
          location.storefrontAddress?.locality,
          location.storefrontAddress?.administrativeArea,
          location.storefrontAddress?.postalCode
        ].filter(Boolean).join(', '),
        placeId: location.metadata?.placeId || ''
      }))
    });
  } catch (error) {
    next(error);
  }
};

const importGoogleLocation = async (req, res, next) => {
  try {
    const connection = await getOwnedGoogleConnection(req.user._id);
    if (!connection) return res.status(409).json({ success: false, message: 'Connect a Google account first.' });
    const locations = await listLocations(connection);
    const location = locations.find(item => item.name === req.body.locationName);
    if (!location) {
      return res.status(404).json({ success: false, message: 'That location is not available in your connected Google account.' });
    }
    if (!location.title) {
      return res.status(400).json({ success: false, message: 'Google did not provide a name for this location.' });
    }

    const existingBusiness = await Business.findOne({
      userId: req.user._id,
      googleAccountName: location.accountName,
      googleLocationName: location.name
    });
    if (existingBusiness) {
      return res.status(409).json({ success: false, message: 'This Google location has already been added.' });
    }

    const address = [
      ...(location.storefrontAddress?.addressLines || []),
      location.storefrontAddress?.locality,
      location.storefrontAddress?.administrativeArea,
      location.storefrontAddress?.postalCode
    ].filter(Boolean).join(', ');
    const business = await createGoogleBusinessRecord(req, {
      businessName: location.title,
      category: location.categories?.primaryCategory?.displayName || '',
      address,
      phone: location.phoneNumbers?.primaryPhone || '',
      website: location.websiteUri || '',
      googlePlaceId: location.metadata?.placeId || undefined,
      googleLocationName: location.name,
      googleAccountName: location.accountName,
      googleLocationTitle: location.title
    });
    res.status(201).json({ success: true, data: business });
  } catch (error) {
    next(error);
  }
};

const selectGoogleLocation = async (req, res, next) => {
  try {
    const business = await Business.findOne({ _id: req.params.id, userId: req.user._id });
    if (!business) return res.status(404).json({ success: false, message: 'Business not found' });
    if (typeof req.body.locationName !== 'string' || !req.body.locationName.startsWith('locations/')) {
      return res.status(400).json({ success: false, message: 'Select a valid Google Business Profile location.' });
    }
    const connection = await getOwnedGoogleConnection(req.user._id);
    if (!connection) return res.status(409).json({ success: false, message: 'Connect a Google account first.' });
    const locations = await listLocations(connection);
    const location = locations.find(item => item.name === req.body.locationName);
    if (!location) return res.status(404).json({ success: false, message: 'That location is not available in the connected Google account.' });

    business.googleLocationName = location.name;
    business.googleAccountName = location.accountName;
    business.googleLocationTitle = location.title;
    business.googlePlaceId = location.metadata?.placeId || business.googlePlaceId;
    if (location.storefrontAddress?.addressLines) {
      business.address = [
        ...location.storefrontAddress.addressLines,
        location.storefrontAddress.locality,
        location.storefrontAddress.administrativeArea,
        location.storefrontAddress.postalCode
      ].filter(Boolean).join(', ');
    }
    await business.save();
    await AuditLog.create({
      userId: req.user._id,
      action: 'business.google_location_link',
      resource: 'Business',
      resourceId: business._id,
      ipAddress: req.ip
    });
    res.json({ success: true, message: 'Google Business Profile location linked.', data: { locationName: location.title } });
  } catch (error) {
    next(error);
  }
};

const disconnectGoogle = async (req, res, next) => {
  try {
    let business = null;
    if (req.params.id) {
      business = await Business.findOne({ _id: req.params.id, userId: req.user._id });
      if (!business) return res.status(404).json({ success: false, message: 'Business not found' });
    }

    const connection = await GoogleConnection.findOne({
      userId: req.user._id,
      status: 'active',
      googleAccountNames: { $exists: true, $ne: [] }
    }).select('+accessToken +refreshToken');
    clearGoogleCache(req.user._id);

    let revocationConfirmed = true;
    if (connection) {
      try {
        if (connection.refreshToken) {
          const token = decryptToken(connection.refreshToken);
          revocationConfirmed = await revokeToken(token);
        }
      } catch (revokeErr) {
        console.warn('[Google OAuth] Token revocation request failed:', revokeErr.message);
        revocationConfirmed = false;
      }

      await GoogleConnection.updateOne(
        { _id: connection._id },
        {
          $set: { status: 'revoked', disconnectedAt: new Date() },
          $unset: { accessToken: 1, refreshToken: 1 }
        }
      );
    } else {
      await GoogleConnection.updateMany(
        { userId: req.user._id, status: 'active' },
        {
          $set: { status: 'revoked', disconnectedAt: new Date() },
          $unset: { accessToken: 1, refreshToken: 1 }
        }
      );
    }

    await Business.updateMany(
      { userId: req.user._id },
      {
        $unset: { googleLocationName: 1, googleAccountName: 1, googleLocationTitle: 1 },
        $set: { googleSyncStatus: 'idle' }
      }
    );

    await AuditLog.create({
      userId: req.user._id,
      action: 'business.google_disconnect',
      resource: 'GoogleConnection',
      resourceId: business ? business._id : undefined,
      ipAddress: req.ip
    });

    // Send disconnection notification email to the authenticated owner's registered email
    try {
      const owner = await mongoose.model('User').findById(req.user._id).select('name email');
      if (owner?.email) {
        await sendGoogleBusinessDisconnectedEmail({
          to: owner.email,
          name: owner.name,
          businessName: business?.businessName
        });
      }
    } catch (emailErr) {
      console.error('[Google OAuth] Could not send disconnection email:', emailErr.message);
    }

    res.json({
      success: true,
      revocationConfirmed,
      message: revocationConfirmed
        ? 'Google Business Profile disconnected.'
        : 'Disconnected locally, but Google did not confirm token revocation. You may also revoke access from your Google Account settings.'
    });
  } catch (error) {
    next(error);
  }
};

const googleRating = (starRating) => ({
  ONE: 1,
  TWO: 2,
  THREE: 3,
  FOUR: 4,
  FIVE: 5
}[starRating] || 3);

const syncGoogleReviews = async (req, res, next) => {
  try {
    const business = await Business.findOne({ _id: req.params.id, userId: req.user._id });
    if (!business) return res.status(404).json({ success: false, message: 'Business not found' });

    const connection = business.googleLocationName
      ? await getOwnedGoogleConnection(req.user._id)
      : null;

    if (!business.googleLocationName || !connection) {
      const { seeded } = await ensureStoredReviewsForBusiness(business);
      const reviews = await Review.find({ businessId: business._id }).sort({ reviewDate: -1 });
      business.googleLastSyncedAt = new Date();
      business.googleSyncStatus = 'synced';
      business.googleLastSyncError = undefined;
      await business.save();

      await AuditLog.create({
        userId: req.user._id,
        action: 'business.sync_reviews',
        resource: 'Business',
        resourceId: business._id,
        ipAddress: req.ip
      });

      return res.json({
        success: true,
        isLiveGoogleSync: false,
        isSampleDataset: reviews.some(r => r.source === 'sample'),
        newReviewsCount: seeded ? reviews.length : 0,
        lastSyncedAt: business.googleLastSyncedAt,
        message: seeded
          ? `Loaded ${reviews.length} sample stored review(s) for "${business.businessName}".`
          : `Loaded ${reviews.length} stored review(s) for "${business.businessName}".`,
        data: reviews
      });
    }
    let googleReviews;
    let settings;
    try {
      [googleReviews, settings] = await Promise.all([
        listReviews(connection, `${business.googleAccountName}/${business.googleLocationName}`),
        ResponseSetting.findOne({ businessId: business._id })
      ]);
    } catch (syncError) {
      business.googleSyncStatus = 'error';
      business.googleLastSyncError = syncError.message;
      await business.save();
      throw syncError;
    }

    const newReviews = [];
    let autoReplyFailures = 0;
    for (const googleReview of googleReviews) {
      const reviewName = googleReview.name;
      if (!reviewName) continue;
      const rating = googleRating(googleReview.starRating);
      const reviewData = {
        authorName: googleReview.reviewer?.displayName || 'Google customer',
        rating,
        comment: googleReview.comment || '',
        sentiment: rating >= 4 ? 'positive' : rating <= 2 ? 'negative' : 'neutral',
        source: 'google',
        googleReviewName: reviewName,
        reviewDate: googleReview.createTime ? new Date(googleReview.createTime) : new Date()
      };
      let review = await Review.findOne({ businessId: business._id, reviewId: reviewName });
      const isNewReview = !review;
      if (review) {
        Object.assign(review, reviewData);
      } else {
        review = new Review({
          businessId: business._id,
          reviewId: reviewName,
          ...reviewData
        });
      }
      if (googleReview.reviewReply?.comment) {
        review.editedReplyText = googleReview.reviewReply.comment;
        review.replyStatus = 'sent';
        review.repliedAt = googleReview.reviewReply.updateTime
          ? new Date(googleReview.reviewReply.updateTime)
          : new Date();
      }
      await review.save();

      if (isNewReview) {
        if (settings?.autoReplyEnabled && !googleReview.reviewReply?.comment) {
          try {
            const aiResult = await generateAIReply({ review, business, settings });
            review.aiReplyText = aiResult.replyText;
            review.replyStatus = 'generated';
            await review.save();
            await AiGenerationLog.create({
              reviewId: review._id,
              businessId: business._id,
              promptUsed: aiResult.promptUsed,
              aiResponse: aiResult.replyText,
              model: aiResult.model,
              tokensUsed: aiResult.tokensUsed,
              durationMs: aiResult.durationMs,
              status: aiResult.status
            });
          } catch (error) {
            review.replyStatus = 'failed';
            await review.save();
            await AiGenerationLog.create({
              reviewId: review._id,
              businessId: business._id,
              model: settings.aiModel,
              status: 'error',
              errorMessage: error.message
            });
            autoReplyFailures += 1;
          }
        }
        await logWebhookEvent('review.created', {
          reviewId: review._id,
          businessId: business._id,
          authorName: review.authorName,
          rating: review.rating
        }, 'google');
        newReviews.push(review);
      }
    }

    business.googleLastSyncedAt = new Date();
    business.googleSyncStatus = 'synced';
    business.googleLastSyncError = undefined;
    await business.save();
    if (newReviews.length > 0) {
      const notification = await Notification.create({
        userId: req.user._id,
        type: 'new_review',
        title: 'Google Business Profile reviews synced',
        message: `${newReviews.length} new review(s) imported for ${business.businessName}.`,
        relatedBusiness: business._id
      });
      broadcastRealtimeEvent('reviews.synced', {
        reviewIds: newReviews.map(review => review._id),
        count: newReviews.length,
        businessId: business._id,
        source: 'google'
      }, req.user._id);
      broadcastRealtimeEvent('notification.created', {
        notificationId: notification._id,
        type: notification.type
      }, req.user._id);
    }
    await AuditLog.create({
      userId: req.user._id,
      action: 'business.sync_reviews',
      resource: 'Business',
      resourceId: business._id,
      ipAddress: req.ip
    });
    res.json({
      success: true,
      message: newReviews.length
        ? `Synced ${newReviews.length} new review(s) from Google Business Profile.${autoReplyFailures ? ` AI drafting failed for ${autoReplyFailures} review(s); see generation logs.` : ''}`
        : 'Google Business Profile is up to date. No new reviews found.',
      isLiveGoogleSync: true,
      newReviewsCount: newReviews.length,
      autoReplyFailures,
      lastSyncedAt: business.googleLastSyncedAt,
      data: newReviews
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Identify or create a business by name or Google Business Profile URL and fetch its MongoDB reviews
// @route   POST /api/businesses/fetch-reviews
// @access  Private
const fetchBusinessReviewsByInput = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({
        success: false,
        message: 'Unable to connect to the database right now. Please try again shortly.'
      });
    }

    const rawInput = req.body.businessInput ?? req.body.query ?? req.body.url ?? req.body.businessName;
    const parsed = parseBusinessInput(rawInput);

    const matchConditions = [{ normalizedKey: parsed.normalizedKey }];
    if (parsed.googlePlaceId) {
      matchConditions.push({ googlePlaceId: parsed.googlePlaceId });
    }
    if (parsed.googleProfileUrl) {
      matchConditions.push({ googleProfileUrl: parsed.googleProfileUrl });
    }
    if (parsed.businessName) {
      matchConditions.push({
        businessName: { $regex: `^${escapeRegex(parsed.businessName)}$`, $options: 'i' }
      });
    }

    let business = await Business.findOne({
      userId: req.user._id,
      $or: matchConditions
    });

    let createdBusiness = false;
    if (!business) {
      business = await Business.create({
        userId: req.user._id,
        businessName: parsed.businessName,
        category: parsed.isUrl ? 'Google Business Profile' : 'Local Business',
        googleProfileUrl: parsed.googleProfileUrl,
        googlePlaceId: parsed.googlePlaceId,
        normalizedKey: parsed.normalizedKey
      });
      await ResponseSetting.create({
        businessId: business._id,
        tone: 'professional',
        aiModel: 'gemini-3.5-flash-lite',
        autoReplyEnabled: false,
        language: 'en',
        maxReplyLength: 300,
        customInstructions: `Thank them on behalf of ${business.businessName}.`
      });
      await AuditLog.create({
        userId: req.user._id,
        action: 'business.connect_profile_url',
        resource: 'Business',
        resourceId: business._id,
        ipAddress: req.ip
      });
      createdBusiness = true;
    } else {
      let updated = false;
      if (!business.normalizedKey) {
        business.normalizedKey = parsed.normalizedKey;
        updated = true;
      }
      if (parsed.googleProfileUrl && !business.googleProfileUrl) {
        business.googleProfileUrl = parsed.googleProfileUrl;
        updated = true;
      }
      if (parsed.googlePlaceId && !business.googlePlaceId) {
        business.googlePlaceId = parsed.googlePlaceId;
        updated = true;
      }
      if (updated) await business.save();
    }

    const { seeded } = await ensureStoredReviewsForBusiness(business);
    const reviews = await Review.find({ businessId: business._id }).sort({ reviewDate: -1 });
    const hasSampleReviews = reviews.some(r => r.source === 'sample');

    res.status(createdBusiness ? 201 : 200).json({
      success: true,
      createdBusiness,
      isSampleDataset: seeded || hasSampleReviews,
      message: seeded
        ? `Loaded ${reviews.length} sample stored reviews for "${business.businessName}".`
        : `Loaded ${reviews.length} stored review(s) for "${business.businessName}".`,
      data: {
        business,
        reviews
      }
    });
  } catch (error) {
    if (error.statusCode === 400) {
      return res.status(400).json({ success: false, message: error.message });
    }
    console.error('[Business Fetch Reviews] Unexpected error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Could not load reviews right now. Please check your input and try again.'
    });
  }
};

module.exports = {
  getBusinesses,
  getBusiness,
  createBusiness,
  updateBusiness,
  deleteBusiness,
  getBusinessSettings,
  updateBusinessSettings,
  getGoogleStatus,
  connectGoogle,
  connectGoogleAccount,
  getGoogleSetupStatus,
  googleOAuthCallback,
  getGoogleLocations,
  getAvailableGoogleLocations,
  importGoogleLocation,
  selectGoogleLocation,
  disconnectGoogle,
  syncGoogleReviews,
  fetchBusinessReviewsByInput
};
