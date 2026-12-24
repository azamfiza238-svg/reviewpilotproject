const mongoose = require('mongoose');

const PREDEFINED_SAMPLE_REVIEWS = [
  {
    authorName: 'Ayesha Siddiqui',
    rating: 5,
    comment: 'Excellent service, clean environment, and very responsive staff. Highly recommended!',
    sentiment: 'positive',
    daysAgo: 2
  },
  {
    authorName: 'Bilal Ahmed',
    rating: 4,
    comment: 'Great overall experience. Quality was consistent, though waiting time was slightly long.',
    sentiment: 'positive',
    daysAgo: 6
  },
  {
    authorName: 'Hina Tariq',
    rating: 3,
    comment: 'Decent experience overall, but communication could be clearer during peak hours.',
    sentiment: 'neutral',
    daysAgo: 12
  },
  {
    authorName: 'Usman Raza',
    rating: 2,
    comment: 'Service felt rushed on my last visit and my inquiry was not followed up promptly.',
    sentiment: 'negative',
    daysAgo: 19
  }
];

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const looksLikeUrl = (value) =>
  /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(value) ||
  /^www\./i.test(value) ||
  /(google\.com|goo\.gl|g\.page|business\.google\.com)/i.test(value);

const extractBusinessNameFromUrl = (parsedUrl) => {
  const queryName = parsedUrl.searchParams.get('q') || parsedUrl.searchParams.get('query');
  if (queryName && !queryName.startsWith('place_id:')) {
    return decodeURIComponent(queryName).replace(/\+/g, ' ').trim();
  }

  const placeMatch = parsedUrl.pathname.match(/\/maps\/place\/([^/]+)/i);
  if (placeMatch && placeMatch[1]) {
    return decodeURIComponent(placeMatch[1]).replace(/\+/g, ' ').trim();
  }

  const gPageMatch = parsedUrl.hostname.toLowerCase() === 'g.page'
    ? parsedUrl.pathname.split('/').filter(Boolean)[0]
    : null;
  if (gPageMatch && gPageMatch !== 'r') {
    return decodeURIComponent(gPageMatch).replace(/[-_]+/g, ' ').trim();
  }

  return parsedUrl.hostname.replace(/^www\./i, '');
};

const parseBusinessInput = (rawInput) => {
  if (typeof rawInput !== 'string') {
    const err = new Error('Please enter a business name or Google Business Profile URL.');
    err.statusCode = 400;
    throw err;
  }

  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length < 2) {
    const err = new Error('Please enter a valid business name or Google Business Profile URL.');
    err.statusCode = 400;
    throw err;
  }

  if (looksLikeUrl(trimmed)) {
    const candidate = /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(trimmed) ? trimmed : `https://${trimmed}`;
    let parsedUrl;
    try {
      parsedUrl = new URL(candidate);
    } catch {
      const err = new Error('Please enter a valid Google Business Profile URL.');
      err.statusCode = 400;
      throw err;
    }

    if (!['http:', 'https:'].includes(parsedUrl.protocol) || !parsedUrl.hostname || !parsedUrl.hostname.includes('.')) {
      const err = new Error('Please enter a valid Google Business Profile URL starting with http:// or https://.');
      err.statusCode = 400;
      throw err;
    }

    const placeIdParam = parsedUrl.searchParams.get('placeid') || parsedUrl.searchParams.get('place_id');
    const chijMatch = candidate.match(/(ChIJ[a-zA-Z0-9_-]{10,})/);
    const googlePlaceId = placeIdParam || (chijMatch ? chijMatch[1] : undefined);

    const normalizedUrl = `${parsedUrl.origin}${parsedUrl.pathname.replace(/\/+$/, '')}${parsedUrl.search}`.toLowerCase();
    const normalizedKey = googlePlaceId
      ? `place:${googlePlaceId.toLowerCase()}`
      : `url:${normalizedUrl}`;

    const extractedName = extractBusinessNameFromUrl(parsedUrl);
    const businessName = extractedName && extractedName.length >= 2
      ? extractedName
      : 'Google Business Profile';

    return {
      isUrl: true,
      businessName,
      googleProfileUrl: parsedUrl.toString(),
      googlePlaceId,
      normalizedKey
    };
  }

  if (!/[a-zA-Z0-9\u00C0-\u024F]/.test(trimmed)) {
    const err = new Error('Please enter a valid business name.');
    err.statusCode = 400;
    throw err;
  }

  const normalizedName = trimmed.replace(/\s+/g, ' ');
  return {
    isUrl: false,
    businessName: normalizedName,
    googleProfileUrl: undefined,
    googlePlaceId: undefined,
    normalizedKey: `name:${normalizedName.toLowerCase()}`
  };
};

const ensureStoredReviewsForBusiness = async (business) => {
  const Review = mongoose.model('Review');
  const existingCount = await Review.countDocuments({ businessId: business._id });
  if (existingCount > 0) {
    return { seeded: false, insertedCount: 0 };
  }

  const now = Date.now();
  const operations = PREDEFINED_SAMPLE_REVIEWS.map((item, idx) => {
    const reviewId = `sample_${business._id.toString()}_${idx + 1}`;
    const reviewDate = new Date(now - item.daysAgo * 24 * 60 * 60 * 1000);
    return {
      updateOne: {
        filter: { businessId: business._id, reviewId },
        update: {
          $setOnInsert: {
            businessId: business._id,
            reviewId,
            authorName: item.authorName,
            rating: item.rating,
            comment: `${item.comment} (${business.businessName})`,
            sentiment: item.sentiment,
            source: 'sample',
            replyStatus: 'pending',
            reviewDate
          }
        },
        upsert: true
      }
    };
  });

  const result = await Review.bulkWrite(operations, { ordered: false });
  return {
    seeded: true,
    insertedCount: result.upsertedCount || PREDEFINED_SAMPLE_REVIEWS.length
  };
};

module.exports = {
  parseBusinessInput,
  ensureStoredReviewsForBusiness,
  escapeRegex,
  PREDEFINED_SAMPLE_REVIEWS
};
