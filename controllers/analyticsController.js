const mongoose = require('mongoose');
const AnalyticsSnapshot = mongoose.model('AnalyticsSnapshot');
const Review = mongoose.model('Review');
const Business = mongoose.model('Business');
const AiGenerationLog = mongoose.model('AiGenerationLog');

// @desc    Get comprehensive analytics for a business
// @route   GET /api/analytics/:businessId
// @access  Private
const getAnalytics = async (req, res, next) => {
  try {
    const business = await Business.findOne({ _id: req.params.businessId, userId: req.user._id });
    if (!business) {
      return res.status(404).json({ success: false, message: 'Business not found' });
    }

    // Fetch reviews for real-time rating and performance calculation
    const reviews = await Review.find({ businessId: req.params.businessId });
    const totalReviews = reviews.length;

    const ratingDistribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let totalRatingSum = 0;
    let repliedCount = 0;
    let pendingCount = 0;
    let positiveCount = 0;
    let neutralCount = 0;
    let negativeCount = 0;

    reviews.forEach(r => {
      ratingDistribution[r.rating] = (ratingDistribution[r.rating] || 0) + 1;
      totalRatingSum += r.rating;
      if (['approved', 'sent'].includes(r.replyStatus)) repliedCount++;
      if (r.replyStatus === 'pending') pendingCount++;
      if (r.sentiment === 'positive') positiveCount++;
      else if (r.sentiment === 'negative') negativeCount++;
      else neutralCount++;
    });

    const averageRating = totalReviews > 0 ? Math.round((totalRatingSum / totalReviews) * 10) / 10 : 0;
    const responseRate = totalReviews > 0 ? Math.round((repliedCount / totalReviews) * 100) : 0;
    const sentimentScore = totalReviews > 0
      ? Math.round(((positiveCount * 1 + neutralCount * 0.5) / totalReviews) * 100)
      : 0;

    // AI Generation stats for this business
    const aiLogs = await AiGenerationLog.find({ businessId: req.params.businessId });
    const totalAiGenerations = aiLogs.length;
    const totalTokens = aiLogs.reduce((acc, log) => acc + (log.tokensUsed || 0), 0);
    const avgDurationMs = totalAiGenerations > 0
      ? Math.round(aiLogs.reduce((acc, log) => acc + (log.durationMs || 0), 0) / totalAiGenerations)
      : 0;

    // Get the latest stored snapshot (or construct live current snapshot)
    const latestSnapshot = await AnalyticsSnapshot.findOne({ businessId: req.params.businessId })
      .sort({ snapshotDate: -1 });

    const currentData = {
      totalReviews,
      averageRating,
      sentimentScore,
      positiveCount,
      neutralCount,
      negativeCount,
      repliedCount,
      pendingCount,
      responseRate,
      ratingDistribution,
      aiStats: {
        totalGenerations: totalAiGenerations,
        totalTokens,
        avgDurationMs
      },
      snapshotDate: latestSnapshot?.snapshotDate || new Date()
    };

    // Get historical snapshots
    const history = await AnalyticsSnapshot.find({ businessId: req.params.businessId })
      .sort({ snapshotDate: -1 })
      .limit(14);

    res.json({
      success: true,
      data: {
        current: currentData,
        history: history.reverse()
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Generate/refresh analytics snapshot for a business
// @route   POST /api/analytics/:businessId/refresh
// @access  Private
const refreshAnalytics = async (req, res, next) => {
  try {
    const business = await Business.findOne({ _id: req.params.businessId, userId: req.user._id });
    if (!business) {
      return res.status(404).json({ success: false, message: 'Business not found' });
    }

    // Aggregate review data
    const reviews = await Review.find({ businessId: req.params.businessId });
    const totalReviews = reviews.length;
    const averageRating = totalReviews > 0
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / totalReviews
      : 0;

    const positiveCount = reviews.filter(r => r.sentiment === 'positive').length;
    const neutralCount = reviews.filter(r => r.sentiment === 'neutral').length;
    const negativeCount = reviews.filter(r => r.sentiment === 'negative').length;
    const repliedCount = reviews.filter(r => ['approved', 'sent'].includes(r.replyStatus)).length;
    const pendingCount = reviews.filter(r => r.replyStatus === 'pending').length;

    // Calculate sentiment score (0-100)
    const sentimentScore = totalReviews > 0
      ? Math.round(((positiveCount * 1 + neutralCount * 0.5) / totalReviews) * 100)
      : 0;

    // Create new snapshot
    const snapshot = await AnalyticsSnapshot.create({
      businessId: req.params.businessId,
      totalReviews,
      averageRating: Math.round(averageRating * 100) / 100,
      sentimentScore,
      positiveCount,
      neutralCount,
      negativeCount,
      repliedCount,
      pendingCount,
      snapshotDate: new Date()
    });

    res.status(201).json({ success: true, data: snapshot });
  } catch (error) {
    next(error);
  }
};

// @desc    Get global overview analytics across all businesses
// @route   GET /api/analytics/overview/all
// @access  Private
const getOverview = async (req, res, next) => {
  try {
    const businesses = await Business.find({ userId: req.user._id }).select('_id businessName');
    const bizIds = businesses.map(b => b._id);

    const reviews = await Review.find({ businessId: { $in: bizIds } });
    const totalReviews = reviews.length;
    const pendingCount = reviews.filter(r => r.replyStatus === 'pending').length;
    const approvedCount = reviews.filter(r => r.replyStatus === 'approved').length;
    const sentCount = reviews.filter(r => r.replyStatus === 'sent').length;

    const positiveCount = reviews.filter(r => r.sentiment === 'positive').length;
    const neutralCount = reviews.filter(r => r.sentiment === 'neutral').length;
    const negativeCount = reviews.filter(r => r.sentiment === 'negative').length;

    const avgRating = totalReviews > 0
      ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / totalReviews) * 10) / 10
      : 0;

    res.json({
      success: true,
      data: {
        totalBusinesses: businesses.length,
        totalReviews,
        pendingCount,
        approvedCount,
        sentCount,
        avgRating,
        positiveCount,
        neutralCount,
        negativeCount,
        replyRate: totalReviews > 0 ? Math.round(((approvedCount + sentCount) / totalReviews) * 100) : 0
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { getAnalytics, refreshAnalytics, getOverview };
