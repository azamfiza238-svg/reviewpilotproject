const mongoose = require('mongoose');
const Review = mongoose.model('Review');
const Business = mongoose.model('Business');
const GoogleConnection = mongoose.model('GoogleConnection');
const ResponseSetting = mongoose.model('ResponseSetting');
const AiGenerationLog = mongoose.model('AiGenerationLog');
const Notification = mongoose.model('Notification');
const AuditLog = mongoose.model('AuditLog');
const { generateAIReply } = require('../services/aiService');
const { logWebhookEvent } = require('../utils/webhook');
const { publishReply } = require('../services/googleBusinessProfile');
const { broadcastRealtimeEvent } = require('../services/realtimeService');

// @desc    Get reviews for user's businesses (with pagination, filters, sorting & live statistics)
// @route   GET /api/reviews
// @access  Private
const getReviews = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const filter = {};

    // 1. Ensure user only sees reviews for businesses they own
    if (req.query.businessId) {
      if (!mongoose.isValidObjectId(req.query.businessId)) {
        return res.status(400).json({ success: false, message: 'Invalid business ID format' });
      }
      const business = await Business.findOne({ _id: req.query.businessId, userId: req.user._id });
      if (!business) {
        return res.status(404).json({ success: false, message: 'Business not found' });
      }
      filter.businessId = req.query.businessId;
    } else {
      const userBusinesses = await Business.find({ userId: req.user._id }).select('_id');
      const userBizIds = userBusinesses.map(b => b._id);
      filter.businessId = { $in: userBizIds };
    }

    // 2. Strict Query Parameter Validations & Filters
    if (req.query.sentiment !== undefined && req.query.sentiment !== '') {
      if (!['positive', 'neutral', 'negative'].includes(req.query.sentiment)) {
        return res.status(400).json({ success: false, message: 'Invalid sentiment filter. Allowed values: positive, neutral, negative' });
      }
      filter.sentiment = req.query.sentiment;
    }

    if (req.query.replyStatus !== undefined && req.query.replyStatus !== '') {
      if (!['pending', 'generated', 'edited', 'approved', 'sent', 'skipped', 'failed'].includes(req.query.replyStatus)) {
        return res.status(400).json({ success: false, message: 'Invalid replyStatus filter' });
      }
      filter.replyStatus = req.query.replyStatus;
    }

    if (req.query.rating !== undefined && req.query.rating !== '') {
      const ratingNum = Number(req.query.rating);
      if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
        return res.status(400).json({ success: false, message: 'Rating filter must be an integer between 1 and 5' });
      }
      filter.rating = ratingNum;
    }

    if (req.query.source !== undefined && req.query.source !== '') {
      if (!['google', 'manual', 'sample'].includes(req.query.source)) {
        return res.status(400).json({ success: false, message: 'Invalid source filter. Allowed values: google, manual, sample' });
      }
      filter.source = req.query.source;
    }

    // Date range filter
    if (req.query.startDate !== undefined && req.query.startDate !== '') {
      if (isNaN(Date.parse(req.query.startDate))) {
        return res.status(400).json({ success: false, message: 'Invalid startDate parameter' });
      }
      filter.reviewDate = filter.reviewDate || {};
      filter.reviewDate.$gte = new Date(req.query.startDate);
    }

    if (req.query.endDate !== undefined && req.query.endDate !== '') {
      if (isNaN(Date.parse(req.query.endDate))) {
        return res.status(400).json({ success: false, message: 'Invalid endDate parameter' });
      }
      filter.reviewDate = filter.reviewDate || {};
      filter.reviewDate.$lte = new Date(req.query.endDate);
    }

    // Keyword search across author name or comment
    if (req.query.search && req.query.search.trim()) {
      const s = req.query.search.trim();
      filter.$or = [
        { authorName: { $regex: s, $options: 'i' } },
        { comment: { $regex: s, $options: 'i' } }
      ];
    }

    // 3. Sorting
    const sortField = ['reviewDate', 'rating', 'authorName'].includes(req.query.sortBy)
      ? req.query.sortBy
      : 'reviewDate';
    const sortOrder = req.query.order === 'asc' ? 1 : -1;
    const sort = { [sortField]: sortOrder };

    // 4. Query Reviews and Total Count
    const [reviews, total] = await Promise.all([
      Review.find(filter)
        .populate('businessId', 'businessName category address')
        .sort(sort)
        .skip(skip)
        .limit(limit),
      Review.countDocuments(filter)
    ]);

    // 5. Aggregate overall statistics for the current user's businesses
    const userBusinesses = await Business.find({ userId: req.user._id }).select('_id');
    const baseMatch = { businessId: { $in: userBusinesses.map(b => b._id) } };
    if (req.query.businessId && mongoose.isValidObjectId(req.query.businessId)) {
      baseMatch.businessId = new mongoose.Types.ObjectId(req.query.businessId);
    }

    const statsAgg = await Review.aggregate([
      { $match: baseMatch },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          avgRating: { $avg: '$rating' },
          positiveCount: { $sum: { $cond: [{ $eq: ['$sentiment', 'positive'] }, 1, 0] } },
          neutralCount: { $sum: { $cond: [{ $eq: ['$sentiment', 'neutral'] }, 1, 0] } },
          negativeCount: { $sum: { $cond: [{ $eq: ['$sentiment', 'negative'] }, 1, 0] } },
          pendingCount: { $sum: { $cond: [{ $eq: ['$replyStatus', 'pending'] }, 1, 0] } },
          generatedCount: { $sum: { $cond: [{ $eq: ['$replyStatus', 'generated'] }, 1, 0] } },
          editedCount: { $sum: { $cond: [{ $eq: ['$replyStatus', 'edited'] }, 1, 0] } },
          approvedCount: { $sum: { $cond: [{ $eq: ['$replyStatus', 'approved'] }, 1, 0] } },
          sentCount: { $sum: { $cond: [{ $eq: ['$replyStatus', 'sent'] }, 1, 0] } },
          skippedCount: { $sum: { $cond: [{ $eq: ['$replyStatus', 'skipped'] }, 1, 0] } }
        }
      }
    ]);

    const stats = statsAgg[0] || {
      total: 0,
      avgRating: 0,
      positiveCount: 0,
      neutralCount: 0,
      negativeCount: 0,
      pendingCount: 0,
      generatedCount: 0,
      editedCount: 0,
      approvedCount: 0,
      sentCount: 0,
      skippedCount: 0
    };

    if (stats.avgRating) {
      stats.avgRating = Math.round(stats.avgRating * 10) / 10;
    }

    res.json({
      success: true,
      data: reviews,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      },
      stats
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get a single review by ID
// @route   GET /api/reviews/:id
// @access  Private
const getReview = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid review ID format' });
    }

    const review = await Review.findById(req.params.id).populate('businessId', 'businessName userId category address');
    if (!review) {
      return res.status(404).json({ success: false, message: 'Review not found' });
    }

    // Ownership check: business must belong to authenticated user
    if (review.businessId && review.businessId.userId && review.businessId.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized to view this review' });
    }

    res.json({ success: true, data: review });
  } catch (error) {
    next(error);
  }
};

// @desc    Create a manually entered customer review
// @route   POST /api/reviews
// @access  Private
const createReview = async (req, res, next) => {
  try {
    const { businessId, rating, authorName, comment, sentiment, reviewDate, source } = req.body;

    if (!businessId || !mongoose.isValidObjectId(businessId)) {
      return res.status(400).json({ success: false, message: 'Valid business ID is required' });
    }

    // Verify business ownership
    const business = await Business.findOne({ _id: businessId, userId: req.user._id });
    if (!business) {
      return res.status(404).json({ success: false, message: 'Business not found' });
    }

    const reviewId = req.body.reviewId && req.body.reviewId.trim()
      ? req.body.reviewId.trim()
      : `manual_rev_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    // Duplicate prevention: check if reviewId already exists for this business
    const existingReview = await Review.findOne({ businessId: business._id, reviewId });
    if (existingReview) {
      return res.status(409).json({
        success: false,
        message: 'A review with this ID already exists for this business'
      });
    }

    // Auto-detect sentiment from rating if not specified
    let determinedSentiment = sentiment;
    if (!determinedSentiment) {
      if (rating >= 4) determinedSentiment = 'positive';
      else if (rating === 3) determinedSentiment = 'neutral';
      else determinedSentiment = 'negative';
    }

    const review = await Review.create({
      businessId: business._id,
      reviewId,
      authorName: authorName || 'Anonymous',
      rating,
      comment,
      sentiment: determinedSentiment,
      source: source || 'manual',
      replyStatus: 'pending',
      reviewDate: reviewDate ? new Date(reviewDate) : new Date()
    });

    // Check if auto-reply is enabled in business ResponseSetting
    const setting = await ResponseSetting.findOne({ businessId: business._id });
    if (setting && setting.autoReplyEnabled) {
      try {
        const aiResult = await generateAIReply({ review, business, settings: setting });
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
          status: aiResult.status,
          errorMessage: aiResult.errorMessage
        });
      } catch (aiErr) {
        console.warn('Auto-reply generation failed:', aiErr.message);
      }
    }

    // Create notification
    const notification = await Notification.create({
      userId: req.user._id,
      type: 'new_review',
      title: 'New Review Received',
      message: `${review.authorName} left a ${review.rating}-star review on ${business.businessName}`,
      relatedReview: review._id,
      relatedBusiness: business._id
    });
    broadcastRealtimeEvent('review.created', {
      reviewId: review._id,
      businessId: business._id,
      source: review.source
    }, req.user._id);
    broadcastRealtimeEvent('notification.created', {
      notificationId: notification._id,
      type: notification.type
    }, req.user._id);

    await AuditLog.create({
      userId: req.user._id,
      action: 'review.create',
      resource: 'Review',
      resourceId: review._id,
      ipAddress: req.ip
    });

    await logWebhookEvent('review.created', {
      reviewId: review._id,
      businessId: business._id,
      rating: review.rating,
      authorName: review.authorName,
      comment: review.comment
    });

    res.status(201).json({ success: true, data: review });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'Duplicate review detected for this business'
      });
    }
    next(error);
  }
};

// @desc    Generate or regenerate AI reply for a review
// @route   POST /api/reviews/:id/generate-reply
// @access  Private
const generateReply = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid review ID format' });
    }

    const review = await Review.findById(req.params.id).populate('businessId');
    if (!review) {
      return res.status(404).json({ success: false, message: 'Review not found' });
    }

    // Verify ownership
    if (review.businessId && review.businessId.userId && review.businessId.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized for this business' });
    }

    // State transition check: cannot regenerate a review that has already been published
    if (review.replyStatus === 'sent') {
      return res.status(400).json({ success: false, message: 'Cannot generate a new reply for an already published review' });
    }

    // Load business response settings
    const settings = await ResponseSetting.findOne({
      businessId: review.businessId._id || review.businessId
    });

    // Call real AI Service (handles key validation, timeout, provider errors, and AiGenerationLog internally)
    const aiResult = await generateAIReply({
      review,
      business: review.businessId,
      settings: settings || {}
    });

    // Update review with generated draft
    review.aiReplyText = aiResult.replyText;
    review.replyStatus = 'generated';
    await review.save();

    await AuditLog.create({
      userId: req.user._id,
      action: 'review.generate_reply',
      resource: 'Review',
      resourceId: review._id,
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: `AI reply generated via ${aiResult.model}!`,
      meta: {
        model: aiResult.model,
        durationMs: aiResult.durationMs,
        tokensUsed: aiResult.tokensUsed,
        provider: aiResult.provider
      },
      data: review
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
        code: error.code || 'AI_GENERATION_FAILED'
      });
    }
    next(error);
  }
};

// @desc    Update/edit a review reply
// @route   PATCH /api/reviews/:id/edit-reply
// @access  Private
const editReply = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid review ID format' });
    }

    const review = await Review.findById(req.params.id).populate('businessId');
    if (!review) {
      return res.status(404).json({ success: false, message: 'Review not found' });
    }

    if (review.businessId && review.businessId.userId && review.businessId.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized for this business' });
    }

    // State transition check: cannot edit an already published review
    if (review.replyStatus === 'sent') {
      return res.status(400).json({ success: false, message: 'Cannot edit a reply that has already been published' });
    }

    const { editedReplyText } = req.body;
    if (!editedReplyText || !editedReplyText.trim()) {
      return res.status(400).json({ success: false, message: 'Edited reply text cannot be empty' });
    }

    review.editedReplyText = editedReplyText.trim();
    review.replyStatus = 'edited';
    await review.save();

    await AuditLog.create({
      userId: req.user._id,
      action: 'review.edit_reply',
      resource: 'Review',
      resourceId: review._id,
      ipAddress: req.ip
    });

    res.json({ success: true, message: 'Reply draft updated', data: review });
  } catch (error) {
    next(error);
  }
};

// @desc    Approve a review reply
// @route   PATCH /api/reviews/:id/approve
// @access  Private
const approveReply = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid review ID format' });
    }

    const review = await Review.findById(req.params.id).populate('businessId');
    if (!review) {
      return res.status(404).json({ success: false, message: 'Review not found' });
    }

    if (review.businessId && review.businessId.userId && review.businessId.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized for this business' });
    }

    // State transition check: cannot approve an already published reply
    if (review.replyStatus === 'sent') {
      return res.status(400).json({ success: false, message: 'Reply has already been published' });
    }

    const replyText = review.editedReplyText || review.aiReplyText;
    if (!replyText || !replyText.trim()) {
      return res.status(400).json({ success: false, message: 'No draft reply to approve. Generate or write a reply first.' });
    }

    review.replyStatus = 'approved';
    await review.save();

    // Create notification
    const business = review.businessId;
    await Notification.create({
      userId: req.user._id,
      type: 'reply_approved',
      title: 'Reply Approved',
      message: `Reply to ${review.authorName}'s review on ${business ? business.businessName : 'your business'} has been approved.`,
      relatedReview: review._id,
      relatedBusiness: review.businessId._id || review.businessId
    });

    await AuditLog.create({
      userId: req.user._id,
      action: 'review.approve_reply',
      resource: 'Review',
      resourceId: review._id,
      ipAddress: req.ip
    });

    await logWebhookEvent('review.approved', {
      reviewId: review._id,
      businessId: review.businessId._id || review.businessId,
      replyText
    });

    res.json({ success: true, message: 'Reply approved and ready for publishing', data: review });
  } catch (error) {
    next(error);
  }
};

// @desc    Skip reply for a review
// @route   PATCH /api/reviews/:id/skip
// @access  Private
const skipReply = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid review ID format' });
    }

    const review = await Review.findById(req.params.id).populate('businessId');
    if (!review) {
      return res.status(404).json({ success: false, message: 'Review not found' });
    }

    if (review.businessId && review.businessId.userId && review.businessId.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized for this business' });
    }

    // State transition check: cannot skip an already published review
    if (review.replyStatus === 'sent') {
      return res.status(400).json({ success: false, message: 'Cannot skip an already published review' });
    }

    review.replyStatus = 'skipped';
    review.editedReplyText = review.editedReplyText || '[Reply Skipped by User]';
    review.repliedAt = new Date();
    await review.save();

    await AuditLog.create({
      userId: req.user._id,
      action: 'review.skip_reply',
      resource: 'Review',
      resourceId: review._id,
      ipAddress: req.ip
    });

    res.json({ success: true, message: 'Review marked as skipped / resolved', data: review });
  } catch (error) {
    next(error);
  }
};

// @desc    Publish/Send approved reply (Strictly requires prior user approval)
// @route   PATCH /api/reviews/:id/send
// @access  Private
const sendReply = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid review ID format' });
    }

    const review = await Review.findById(req.params.id).populate('businessId');
    if (!review) {
      return res.status(404).json({ success: false, message: 'Review not found' });
    }

    if (review.businessId && review.businessId.userId && review.businessId.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized for this business' });
    }

    if (review.replyStatus !== 'approved') {
      return res.status(400).json({
        success: false,
        message: `Reply must be approved by the user before publishing. Current status: ${review.replyStatus}`
      });
    }

    const replyToSend = review.editedReplyText || review.aiReplyText;
    if (!replyToSend || !replyToSend.trim()) {
      return res.status(400).json({ success: false, message: 'No reply available to send. Generate or write a reply first.' });
    }

    const business = review.businessId;
    if (review.source !== 'google' || !review.googleReviewName || !business?.googleLocationName) {
      return res.status(409).json({
        success: false,
        message: 'This review is not linked to a Google Business Profile review and cannot be published to Google.'
      });
    }
    const connection = await GoogleConnection.findOne({
      userId: req.user._id,
      status: 'active',
      googleAccountNames: { $exists: true, $ne: [] }
    }).select('+accessToken +refreshToken');
    if (!connection) {
      return res.status(409).json({
        success: false,
        message: 'Connect your Google Business Profile before publishing replies.'
      });
    }

    await publishReply(connection, review.googleReviewName, replyToSend.trim());
    review.replyStatus = 'sent';
    review.repliedAt = new Date();
    await review.save();

    await Notification.create({
      userId: req.user._id,
      type: 'reply_sent',
      title: 'Reply Published to Google',
      message: `Your reply to ${review.authorName} on ${business.businessName} was published to Google.`,
      relatedReview: review._id,
      relatedBusiness: business?._id
    });

    await AuditLog.create({
      userId: req.user._id,
      action: 'review.send_reply',
      resource: 'Review',
      resourceId: review._id,
      ipAddress: req.ip
    });

    await logWebhookEvent('review.replied', {
      reviewId: review._id,
      businessId: business._id,
      replyText: replyToSend,
      repliedAt: review.repliedAt,
      isLiveGooglePublished: true
    });

    res.json({
      success: true,
      message: 'Reply successfully published to Google Business Profile.',
      isLiveGooglePublished: true,
      data: review
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete a review
// @route   DELETE /api/reviews/:id
// @access  Private
const deleteReview = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid review ID format' });
    }

    const review = await Review.findById(req.params.id).populate('businessId');
    if (!review) {
      return res.status(404).json({ success: false, message: 'Review not found' });
    }

    if (review.businessId && review.businessId.userId && review.businessId.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized for this business' });
    }

    await Promise.all([
      Review.findByIdAndDelete(req.params.id),
      AiGenerationLog.deleteMany({ reviewId: req.params.id })
    ]);

    await AuditLog.create({
      userId: req.user._id,
      action: 'review.delete',
      resource: 'Review',
      resourceId: req.params.id,
      ipAddress: req.ip
    });

    res.json({ success: true, message: 'Review deleted successfully' });
  } catch (error) {
    next(error);
  }
};

// @desc    Bulk generate AI replies for all pending reviews
// @route   POST /api/reviews/bulk-generate
// @access  Private
const bulkGenerateReplies = async (req, res, next) => {
  try {
    const { businessId } = req.body;
    const filter = { replyStatus: 'pending' };

    if (businessId) {
      if (!mongoose.isValidObjectId(businessId)) {
        return res.status(400).json({ success: false, message: 'Invalid business ID format' });
      }
      const business = await Business.findOne({ _id: businessId, userId: req.user._id });
      if (!business) return res.status(404).json({ success: false, message: 'Business not found' });
      filter.businessId = businessId;
    } else {
      const userBusinesses = await Business.find({ userId: req.user._id }).select('_id');
      filter.businessId = { $in: userBusinesses.map(b => b._id) };
    }

    const pendingReviews = await Review.find(filter).populate('businessId').limit(20);

    if (pendingReviews.length === 0) {
      return res.json({ success: true, message: 'No pending reviews to generate', count: 0 });
    }

    const isConfigured = Boolean(
      (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'your_gemini_api_key_here') ||
      (process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY !== 'your_openai_api_key_here')
    );
    if (!isConfigured) {
      return res.status(503).json({
        success: false,
        message: 'Bulk AI reply generation requires a configured AI provider. Please set GEMINI_API_KEY in server environment variables.',
        code: 'AI_CONFIG_MISSING'
      });
    }

    let generatedCount = 0;
    for (const rev of pendingReviews) {
      try {
        const settings = await ResponseSetting.findOne({ businessId: rev.businessId._id });
        const aiResult = await generateAIReply({ review: rev, business: rev.businessId, settings: settings || {} });
        rev.aiReplyText = aiResult.replyText;
        rev.replyStatus = 'generated';
        await rev.save();
        generatedCount++;
      } catch (err) {
        console.warn(`Bulk generation failed for review ${rev._id}:`, err.message);
      }
    }

    await AuditLog.create({
      userId: req.user._id,
      action: 'review.bulk_generate',
      resource: 'Review',
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: `Generated AI replies for ${generatedCount} review(s)`,
      count: generatedCount
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get AI generation logs for a review
// @route   GET /api/reviews/:id/logs
// @access  Private
const getReviewLogs = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid review ID format' });
    }

    const review = await Review.findById(req.params.id).populate('businessId');
    if (!review) {
      return res.status(404).json({ success: false, message: 'Review not found' });
    }

    if (review.businessId && review.businessId.userId && review.businessId.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized for this business' });
    }

    const logs = await AiGenerationLog.find({ reviewId: req.params.id }).sort({ generatedAt: -1 });
    res.json({ success: true, data: logs });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getReviews,
  getReview,
  createReview,
  generateReply,
  editReply,
  approveReply,
  skipReply,
  sendReply,
  deleteReview,
  bulkGenerateReplies,
  getReviewLogs
};
