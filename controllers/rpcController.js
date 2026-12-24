/**
 * JSON-RPC 2.0 Controller (Assignment 1 Requirement)
 * Provides standardized Remote Procedure Calls for internal calculation services:
 * - Order total calculation (subtotal, tax, shipping)
 * - Discount and promotion evaluation
 * - Sentiment weight scoring
 */

const RPC_METHODS = {
  /**
   * Calculate order total with tax, items, and shipping
   */
  calculateOrderTotal: (params) => {
    const { items = [], taxRate = 0.08, shipping = 5.00 } = params;

    if (!Array.isArray(items) || items.length === 0) {
      throw { code: -32602, message: 'Invalid params: items must be a non-empty array' };
    }

    const subtotal = items.reduce((acc, item) => {
      const price = parseFloat(item.price) || 0;
      const quantity = parseInt(item.quantity) || 1;
      return acc + (price * quantity);
    }, 0);

    const tax = Math.round(subtotal * taxRate * 100) / 100;
    const finalTotal = Math.round((subtotal + tax + shipping) * 100) / 100;

    return {
      subtotal: Math.round(subtotal * 100) / 100,
      taxRate: `${(taxRate * 100).toFixed(1)}%`,
      taxAmount: tax,
      shipping: Math.round(shipping * 100) / 100,
      total: finalTotal,
      itemCount: items.reduce((c, i) => c + (i.quantity || 1), 0)
    };
  },

  /**
   * Apply promotional voucher and calculate discounted amount
   */
  applyDiscount: (params) => {
    const { orderAmount, promoCode = '' } = params;
    const amount = parseFloat(orderAmount);

    if (isNaN(amount) || amount <= 0) {
      throw { code: -32602, message: 'Invalid params: orderAmount must be a positive number' };
    }

    const PROMO_CODES = {
      'WELCOME10': { type: 'percent', value: 10, minAmount: 20 },
      'SAVE20': { type: 'percent', value: 20, minAmount: 50 },
      'FLAT5': { type: 'fixed', value: 5, minAmount: 15 },
      'REVIEWPILOT50': { type: 'percent', value: 50, minAmount: 100 }
    };

    const code = promoCode.toUpperCase().trim();
    const promo = PROMO_CODES[code];

    if (!promo) {
      return {
        applied: false,
        message: 'Invalid or expired promotional code',
        originalAmount: amount,
        discountAmount: 0,
        finalAmount: amount
      };
    }

    if (amount < promo.minAmount) {
      return {
        applied: false,
        message: `Order amount must be at least $${promo.minAmount} for promo ${code}`,
        originalAmount: amount,
        discountAmount: 0,
        finalAmount: amount
      };
    }

    let discount = 0;
    if (promo.type === 'percent') {
      discount = Math.round((amount * (promo.value / 100)) * 100) / 100;
    } else {
      discount = promo.value;
    }

    const finalAmount = Math.max(0, Math.round((amount - discount) * 100) / 100);

    return {
      applied: true,
      promoCode: code,
      discountType: promo.type,
      discountValue: promo.value,
      originalAmount: amount,
      discountAmount: discount,
      finalAmount
    };
  },

  /**
   * Compute review sentiment weight score (0 to 100)
   */
  calculateSentimentWeight: (params) => {
    const { rating, comment = '' } = params;
    const r = parseInt(rating);

    if (isNaN(r) || r < 1 || r > 5) {
      throw { code: -32602, message: 'Invalid params: rating must be between 1 and 5' };
    }

    let baseScore = (r / 5) * 100;
    const lower = comment.toLowerCase();

    // Adjust score based on sentiment keywords
    const positiveWords = ['excellent', 'amazing', 'great', 'love', 'perfect', 'best', 'delicious', 'friendly'];
    const negativeWords = ['terrible', 'worst', 'horrible', 'bad', 'slow', 'rude', 'dirty', 'cold', 'disappointing'];

    let posBonus = 0;
    let negPenalty = 0;

    positiveWords.forEach(w => { if (lower.includes(w)) posBonus += 2.5; });
    negativeWords.forEach(w => { if (lower.includes(w)) negPenalty += 3.5; });

    const adjustedScore = Math.min(100, Math.max(0, Math.round(baseScore + posBonus - negPenalty)));

    return {
      rating: r,
      baseScore,
      adjustedScore,
      sentimentCategory: adjustedScore >= 70 ? 'positive' : adjustedScore >= 45 ? 'neutral' : 'negative'
    };
  },

  /**
   * RPC introspection & health
   */
  systemListMethods: () => {
    return Object.keys(RPC_METHODS);
  }
};

/**
 * Handle incoming JSON-RPC 2.0 requests
 */
const handleJsonRpc = async (req, res) => {
  const { jsonrpc, method, params, id } = req.body;

  // JSON-RPC 2.0 Validation
  if (jsonrpc !== '2.0') {
    return res.status(400).json({
      jsonrpc: '2.0',
      error: { code: -32600, message: 'Invalid Request: jsonrpc version must be "2.0"' },
      id: id || null
    });
  }

  if (!method || typeof method !== 'string') {
    return res.status(400).json({
      jsonrpc: '2.0',
      error: { code: -32600, message: 'Invalid Request: method must be a valid string' },
      id: id || null
    });
  }

  const handler = RPC_METHODS[method];
  if (!handler) {
    return res.status(404).json({
      jsonrpc: '2.0',
      error: { code: -32601, message: `Method not found: "${method}"` },
      id: id || null
    });
  }

  try {
    const result = await handler(params || {});
    return res.json({
      jsonrpc: '2.0',
      result,
      id: id !== undefined ? id : null
    });
  } catch (err) {
    return res.status(400).json({
      jsonrpc: '2.0',
      error: {
        code: err.code || -32603,
        message: err.message || 'Internal RPC error'
      },
      id: id !== undefined ? id : null
    });
  }
};

module.exports = { handleJsonRpc };
