const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { graphql, buildSchema } = require('graphql');

// Reference models registered in Mongoose
const User = mongoose.model('User');
const Business = mongoose.model('Business');
const Review = mongoose.model('Review');
const ResponseSetting = mongoose.model('ResponseSetting');
const AuditLog = mongoose.model('AuditLog');

/**
 * GraphQL Schema Definition Language (SDL)
 * Supports declarative field selection for Mobile vs. Web dashboard clients.
 */
const schema = buildSchema(`
  type User {
    id: ID!
    name: String!
    email: String!
    role: String!
    createdAt: String
  }

  type ResponseSetting {
    tone: String
    aiModel: String
    autoReplyEnabled: Boolean
    customInstructions: String
    language: String
    maxReplyLength: Int
  }

  type ReviewStats {
    total: Int
    avgRating: Float
    positiveCount: Int
    neutralCount: Int
    negativeCount: Int
    pendingCount: Int
    approvedCount: Int
    sentCount: Int
    skippedCount: Int
  }

  type Review {
    id: ID!
    businessId: ID!
    reviewId: String!
    authorName: String!
    rating: Int!
    comment: String
    sentiment: String
    source: String
    aiReplyText: String
    editedReplyText: String
    replyStatus: String!
    reviewDate: String
    repliedAt: String
    business: Business
  }

  type Business {
    id: ID!
    businessName: String!
    category: String
    address: String
    phone: String
    website: String
    status: String
    createdAt: String
    reviews(limit: Int, rating: Int, sentiment: String, replyStatus: String): [Review]
    reviewStats: ReviewStats
    settings: ResponseSetting
  }

  input ReviewInput {
    businessId: ID!
    authorName: String
    rating: Int!
    comment: String
    source: String
  }

  input ResponseSettingInput {
    tone: String
    aiModel: String
    autoReplyEnabled: Boolean
    customInstructions: String
    language: String
    maxReplyLength: Int
  }

  type Query {
    me: User
    businesses(limit: Int): [Business]
    business(id: ID!): Business
    reviews(businessId: ID, rating: Int, sentiment: String, replyStatus: String, source: String, limit: Int): [Review]
    review(id: ID!): Review
    reviewStats(businessId: ID): ReviewStats
  }

  type Mutation {
    createReview(input: ReviewInput!): Review
    updateReplyStatus(id: ID!, status: String!): Review
    updateResponseSettings(businessId: ID!, input: ResponseSettingInput!): ResponseSetting
  }
`);

/**
 * Format a Business document with nested resolvers for GraphQL
 */
function formatBusiness(biz) {
  if (!biz) return null;
  return {
    id: biz._id.toString(),
    businessName: biz.businessName,
    category: biz.category,
    address: biz.address,
    phone: biz.phone,
    website: biz.website,
    status: biz.status,
    createdAt: biz.createdAt ? biz.createdAt.toISOString() : null,

    // Nested reviews resolver
    reviews: async (args) => {
      const filter = { businessId: biz._id };
      if (args.rating) filter.rating = args.rating;
      if (args.sentiment) filter.sentiment = args.sentiment;
      if (args.replyStatus) filter.replyStatus = args.replyStatus;

      const revs = await Review.find(filter)
        .sort({ reviewDate: -1 })
        .limit(args.limit || 50);

      return revs.map(r => formatReview(r, biz));
    },

    // Nested review statistics resolver
    reviewStats: async () => {
      const statsAgg = await Review.aggregate([
        { $match: { businessId: biz._id } },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            avgRating: { $avg: '$rating' },
            positiveCount: { $sum: { $cond: [{ $eq: ['$sentiment', 'positive'] }, 1, 0] } },
            neutralCount: { $sum: { $cond: [{ $eq: ['$sentiment', 'neutral'] }, 1, 0] } },
            negativeCount: { $sum: { $cond: [{ $eq: ['$sentiment', 'negative'] }, 1, 0] } },
            pendingCount: { $sum: { $cond: [{ $eq: ['$replyStatus', 'pending'] }, 1, 0] } },
            approvedCount: { $sum: { $cond: [{ $eq: ['$replyStatus', 'approved'] }, 1, 0] } },
            sentCount: { $sum: { $cond: [{ $eq: ['$replyStatus', 'sent'] }, 1, 0] } },
            skippedCount: { $sum: { $cond: [{ $eq: ['$replyStatus', 'skipped'] }, 1, 0] } }
          }
        }
      ]);

      const s = statsAgg[0] || {
        total: 0,
        avgRating: 0,
        positiveCount: 0,
        neutralCount: 0,
        negativeCount: 0,
        pendingCount: 0,
        approvedCount: 0,
        sentCount: 0,
        skippedCount: 0
      };

      return {
        total: s.total,
        avgRating: s.avgRating ? Math.round(s.avgRating * 10) / 10 : 0,
        positiveCount: s.positiveCount,
        neutralCount: s.neutralCount,
        negativeCount: s.negativeCount,
        pendingCount: s.pendingCount,
        approvedCount: s.approvedCount,
        sentCount: s.sentCount,
        skippedCount: s.skippedCount
      };
    },

    // Nested settings resolver
    settings: async () => {
      const setting = await ResponseSetting.findOne({ businessId: biz._id });
      if (!setting) return null;
      return {
        tone: setting.tone,
        aiModel: setting.aiModel,
        autoReplyEnabled: setting.autoReplyEnabled,
        customInstructions: setting.customInstructions,
        language: setting.language,
        maxReplyLength: setting.maxReplyLength
      };
    }
  };
}

/**
 * Format a Review document with nested business resolver
 */
function formatReview(r, preloadedBiz = null) {
  if (!r) return null;
  return {
    id: r._id.toString(),
    businessId: r.businessId?._id ? r.businessId._id.toString() : r.businessId.toString(),
    reviewId: r.reviewId,
    authorName: r.authorName,
    rating: r.rating,
    comment: r.comment,
    sentiment: r.sentiment,
    source: r.source,
    aiReplyText: r.aiReplyText,
    editedReplyText: r.editedReplyText,
    replyStatus: r.replyStatus,
    reviewDate: r.reviewDate ? r.reviewDate.toISOString() : null,
    repliedAt: r.repliedAt ? r.repliedAt.toISOString() : null,

    // Nested parent business resolver
    business: async () => {
      if (preloadedBiz) return formatBusiness(preloadedBiz);
      if (r.businessId && r.businessId.businessName) {
        return formatBusiness(r.businessId);
      }
      const biz = await Business.findById(r.businessId);
      return formatBusiness(biz);
    }
  };
}

/**
 * GraphQL Root Resolvers
 */
const rootResolvers = {
  // Query: me
  me: async (args, context) => {
    if (!context.user) throw new Error('Authentication required');
    return {
      id: context.user._id.toString(),
      name: context.user.name,
      email: context.user.email,
      role: context.user.role,
      createdAt: context.user.createdAt ? context.user.createdAt.toISOString() : null
    };
  },

  // Query: businesses
  businesses: async (args, context) => {
    if (!context.user) throw new Error('Authentication required');
    const bizs = await Business.find({ userId: context.user._id }).limit(args.limit || 50);
    return bizs.map(formatBusiness);
  },

  // Query: business(id)
  business: async (args, context) => {
    if (!context.user) throw new Error('Authentication required');
    if (!mongoose.isValidObjectId(args.id)) throw new Error('Invalid business ID format');

    const biz = await Business.findOne({ _id: args.id, userId: context.user._id });
    if (!biz) return null;
    return formatBusiness(biz);
  },

  // Query: reviews
  reviews: async (args, context) => {
    if (!context.user) throw new Error('Authentication required');

    const filter = {};
    if (args.businessId) {
      if (!mongoose.isValidObjectId(args.businessId)) throw new Error('Invalid business ID format');
      const biz = await Business.findOne({ _id: args.businessId, userId: context.user._id });
      if (!biz) throw new Error('Not authorized for this business');
      filter.businessId = args.businessId;
    } else {
      const userBizs = await Business.find({ userId: context.user._id }).select('_id');
      filter.businessId = { $in: userBizs.map(b => b._id) };
    }

    if (args.rating) filter.rating = args.rating;
    if (args.sentiment) filter.sentiment = args.sentiment;
    if (args.replyStatus) filter.replyStatus = args.replyStatus;
    if (args.source) filter.source = args.source;

    const revs = await Review.find(filter)
      .populate('businessId')
      .sort({ reviewDate: -1 })
      .limit(args.limit || 50);

    return revs.map(r => formatReview(r));
  },

  // Query: review(id)
  review: async (args, context) => {
    if (!context.user) throw new Error('Authentication required');
    if (!mongoose.isValidObjectId(args.id)) throw new Error('Invalid review ID format');

    const rev = await Review.findById(args.id).populate('businessId');
    if (!rev) return null;

    if (rev.businessId && rev.businessId.userId && rev.businessId.userId.toString() !== context.user._id.toString()) {
      throw new Error('Not authorized to view this review');
    }

    return formatReview(rev);
  },

  // Query: reviewStats(businessId)
  reviewStats: async (args, context) => {
    if (!context.user) throw new Error('Authentication required');

    const match = {};
    if (args.businessId) {
      if (!mongoose.isValidObjectId(args.businessId)) throw new Error('Invalid business ID format');
      const biz = await Business.findOne({ _id: args.businessId, userId: context.user._id });
      if (!biz) throw new Error('Not authorized for this business');
      match.businessId = new mongoose.Types.ObjectId(args.businessId);
    } else {
      const userBizs = await Business.find({ userId: context.user._id }).select('_id');
      match.businessId = { $in: userBizs.map(b => b._id) };
    }

    const statsAgg = await Review.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          avgRating: { $avg: '$rating' },
          positiveCount: { $sum: { $cond: [{ $eq: ['$sentiment', 'positive'] }, 1, 0] } },
          neutralCount: { $sum: { $cond: [{ $eq: ['$sentiment', 'neutral'] }, 1, 0] } },
          negativeCount: { $sum: { $cond: [{ $eq: ['$sentiment', 'negative'] }, 1, 0] } },
          pendingCount: { $sum: { $cond: [{ $eq: ['$replyStatus', 'pending'] }, 1, 0] } },
          approvedCount: { $sum: { $cond: [{ $eq: ['$replyStatus', 'approved'] }, 1, 0] } },
          sentCount: { $sum: { $cond: [{ $eq: ['$replyStatus', 'sent'] }, 1, 0] } },
          skippedCount: { $sum: { $cond: [{ $eq: ['$replyStatus', 'skipped'] }, 1, 0] } }
        }
      }
    ]);

    const s = statsAgg[0] || {
      total: 0,
      avgRating: 0,
      positiveCount: 0,
      neutralCount: 0,
      negativeCount: 0,
      pendingCount: 0,
      approvedCount: 0,
      sentCount: 0,
      skippedCount: 0
    };

    return {
      total: s.total,
      avgRating: s.avgRating ? Math.round(s.avgRating * 10) / 10 : 0,
      positiveCount: s.positiveCount,
      neutralCount: s.neutralCount,
      negativeCount: s.negativeCount,
      pendingCount: s.pendingCount,
      approvedCount: s.approvedCount,
      sentCount: s.sentCount,
      skippedCount: s.skippedCount
    };
  },

  // Mutation: createReview
  createReview: async ({ input }, context) => {
    if (!context.user) throw new Error('Authentication required');
    if (!input.businessId || !mongoose.isValidObjectId(input.businessId)) throw new Error('Valid business ID is required');

    const biz = await Business.findOne({ _id: input.businessId, userId: context.user._id });
    if (!biz) throw new Error('Not authorized for this business');

    if (!input.rating || input.rating < 1 || input.rating > 5) {
      throw new Error('Rating must be an integer between 1 and 5');
    }

    let determinedSentiment = 'neutral';
    if (input.rating >= 4) determinedSentiment = 'positive';
    else if (input.rating <= 2) determinedSentiment = 'negative';

    const reviewId = `rev_gql_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

    const rev = await Review.create({
      businessId: biz._id,
      reviewId,
      authorName: input.authorName ? input.authorName.trim() : 'Anonymous',
      rating: input.rating,
      comment: input.comment ? input.comment.trim() : '',
      sentiment: determinedSentiment,
      source: input.source || 'manual',
      replyStatus: 'pending'
    });

    await AuditLog.create({
      userId: context.user._id,
      action: 'review.create_graphql',
      resource: 'Review',
      resourceId: rev._id,
      ipAddress: context.ip
    });

    return formatReview(rev, biz);
  },

  // Mutation: updateReplyStatus
  updateReplyStatus: async ({ id, status }, context) => {
    if (!context.user) throw new Error('Authentication required');
    if (!mongoose.isValidObjectId(id)) throw new Error('Invalid review ID format');

    const allowed = ['pending', 'generated', 'edited', 'approved', 'sent', 'skipped'];
    if (!allowed.includes(status)) {
      throw new Error(`Invalid status: ${status}. Allowed: ${allowed.join(', ')}`);
    }

    const rev = await Review.findById(id).populate('businessId');
    if (!rev) throw new Error('Review not found');

    if (rev.businessId && rev.businessId.userId && rev.businessId.userId.toString() !== context.user._id.toString()) {
      throw new Error('Not authorized for this business');
    }

    rev.replyStatus = status;
    if (status === 'sent') rev.repliedAt = new Date();
    await rev.save();

    await AuditLog.create({
      userId: context.user._id,
      action: `review.update_status_graphql_${status}`,
      resource: 'Review',
      resourceId: rev._id,
      ipAddress: context.ip
    });

    return formatReview(rev);
  },

  // Mutation: updateResponseSettings
  updateResponseSettings: async ({ businessId, input }, context) => {
    if (!context.user) throw new Error('Authentication required');
    if (!mongoose.isValidObjectId(businessId)) throw new Error('Invalid business ID format');

    const biz = await Business.findOne({ _id: businessId, userId: context.user._id });
    if (!biz) throw new Error('Not authorized for this business');

    const setting = await ResponseSetting.findOneAndUpdate(
      { businessId },
      input,
      { new: true, upsert: true, runValidators: true }
    );

    return {
      tone: setting.tone,
      aiModel: setting.aiModel,
      autoReplyEnabled: setting.autoReplyEnabled,
      customInstructions: setting.customInstructions,
      language: setting.language,
      maxReplyLength: setting.maxReplyLength
    };
  }
};

/**
 * Handle GraphQL Requests (GET and POST)
 */
const handleGraphQL = async (req, res) => {
  const query = req.body?.query || req.query?.query;
  const variables = req.body?.variables || req.query?.variables;

  if (!query || typeof query !== 'string') {
    return res.status(400).json({
      errors: [{ message: 'GraphQL query string must be provided.' }]
    });
  }

  // Parse authentication context from cookies or Bearer header
  let user = null;
  let token = null;

  if (req.cookies && req.cookies.token) {
    token = req.cookies.token;
  } else if (req.headers.cookie) {
    const match = req.headers.cookie.match(/(?:^|;\s*)token=([^;]+)/);
    if (match) token = match[1];
  } else if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      user = await User.findById(decoded.id);
    } catch {
      // Invalid/expired token leaves user as null
    }
  }

  const contextValue = {
    user,
    ip: req.ip,
    headers: req.headers
  };

  try {
    const parsedVariables = typeof variables === 'string' ? JSON.parse(variables) : variables;

    const result = await graphql({
      schema,
      source: query,
      rootValue: rootResolvers,
      contextValue,
      variableValues: parsedVariables
    });

    return res.json(result);
  } catch (err) {
    return res.status(500).json({
      errors: [{ message: err.message || 'Internal GraphQL execution error' }]
    });
  }
};

module.exports = {
  handleGraphQL,
  schema,
  rootResolvers
};
