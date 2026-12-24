/**
 * AI Service for ReviewPilot
 * Generates context-aware, tone-guided customer review replies
 * via real AI providers (Google Gemini, OpenAI).
 *
 * Security & Reliability Principles:
 * 1. API keys are strictly kept on the backend in environment variables.
 * 2. Secrets are stripped from URLs, headers, and error messages before logging or returning.
 * 3. 15-second request timeouts protect against stalled connections.
 * 4. Structured error codes handle missing keys, auth failures, rate limits, and provider outages.
 * 5. Every generation attempt (success or error) is logged in AiGenerationLog with duration and tokens.
 */

const mongoose = require('mongoose');

/**
 * Remove any API keys or credentials from strings before logging or outputting.
 */
function sanitizeSecrets(str) {
  if (!str || typeof str !== 'string') return '';
  return str
    .replace(/key=[a-zA-Z0-9_\-]+/gi, 'key=[REDACTED]')
    .replace(/Bearer\s+[a-zA-Z0-9_\-\.]+/gi, 'Bearer [REDACTED]')
    .replace(/(AIzaSy[a-zA-Z0-9_\-]{33})/gi, '[REDACTED_GEMINI_KEY]')
    .replace(/(AQ\.[a-zA-Z0-9_\-]{30,})/gi, '[REDACTED_GEMINI_KEY]')
    .replace(/(sk-[a-zA-Z0-9_\-]{32,})/gi, '[REDACTED_OPENAI_KEY]');
}

/**
 * Construct an AI prompt based on business profile, customer feedback, and response preferences.
 */
function buildPrompt({ review, business, settings }) {
  const authorName = review.authorName || 'Valued Customer';
  const businessName = business?.businessName || 'Our Business';
  const category = business?.category || 'Local Business';
  const address = business?.address || '';
  const website = business?.website || '';

  const rating = Number(review.rating) || 5;
  const sentiment = review.sentiment || (rating >= 4 ? 'positive' : rating === 3 ? 'neutral' : 'negative');
  const comment = review.comment && review.comment.trim() ? review.comment.trim() : 'No written feedback was provided by the reviewer.';

  const tone = settings?.tone || 'professional';
  const language = settings?.language || 'en';
  const maxLen = Number(settings?.maxReplyLength) || 300;
  const customInstructions = settings?.customInstructions ? settings.customInstructions.trim() : '';

  return `You are a customer experience communications specialist crafting an official business reply to a Google Business Profile review.

BUSINESS PROFILE:
- Business Name: ${businessName}
- Industry / Category: ${category}
${address ? `- Location: ${address}` : ''}
${website ? `- Website: ${website}` : ''}

CUSTOMER REVIEW:
- Reviewer Name: ${authorName}
- Star Rating: ${rating} out of 5 stars
- Assessed Sentiment: ${sentiment}
- Customer Review Comment: "${comment}"

RESPONSE SPECIFICATIONS:
- Response Tone: ${tone} (strictly adhere to this style)
- Target Language: ${language}
- Maximum Character Length: Approximately ${maxLen} characters
${customInstructions ? `- Business-Specific Guidelines: ${customInstructions}` : ''}

TONE & CONTENT GUIDANCE:
* 4-5 Stars (Positive): Express warm and sincere appreciation. Mention specifics from their review if appropriate. Invite them back.
* 3 Stars (Neutral / Mixed): Thank the customer for constructive feedback. Acknowledge their perspective and communicate a genuine commitment to continuous improvement.
* 1-2 Stars (Negative / Critical): Apologize with genuine empathy and professional composure. Do not be defensive or dismissive. Provide a pathway for direct offline contact to resolve their concerns.
* Authenticity: Sound human and attentive. Never include robotic placeholders, quotation marks around the output, or meta-commentary like "Here is your reply:".

OUTPUT:
Output ONLY the final plain text response ready to be published.`;
}

/**
 * Call Google Gemini API
 */
async function callGemini({ prompt, apiKey, model = 'gemini-3.5-flash-lite', timeoutMs = 15000, baseUrl }) {
  const startTime = Date.now();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const endpointBase = baseUrl || 'https://generativelanguage.googleapis.com';
  const activeModel = model || 'gemini-3.5-flash-lite';
  const url = `${endpointBase}/v1beta/models/${activeModel}:generateContent`;

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-goog-api-key': apiKey
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: prompt }]
          }
        ],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 600
        }
      }),
      signal: controller.signal
    });

    clearTimeout(timeoutId);
    const durationMs = Date.now() - startTime;

    if (!response.ok) {
      const errBody = await response.json().catch(() => ({}));
      const rawMsg = errBody.error?.message || `HTTP ${response.status} ${response.statusText}`;
      const safeMsg = sanitizeSecrets(rawMsg);

      const error = new Error(safeMsg);
      error.status = response.status;

      if (response.status === 429) {
        error.code = 'AI_RATE_LIMIT';
        error.message = 'AI provider rate limit reached. Please wait a moment before trying again.';
      } else if (response.status === 400 && (safeMsg.includes('API_KEY_INVALID') || safeMsg.includes('API key not valid'))) {
        error.code = 'AI_AUTH_FAILED';
        error.message = 'The configured Google Gemini API key is invalid or unrecognized.';
      } else if (response.status === 401 || response.status === 403) {
        error.code = 'AI_AUTH_FAILED';
        error.message = 'AI provider authentication failed. Check your API permissions.';
      } else {
        error.code = 'AI_PROVIDER_ERROR';
        error.message = `AI provider error: ${safeMsg}`;
      }
      error.durationMs = durationMs;
      throw error;
    }

    const data = await response.json();
    const candidate = data.candidates?.[0];

    // Check for safety filter blocks or empty responses
    if (!candidate || !candidate.content?.parts?.[0]?.text) {
      const finishReason = candidate?.finishReason || 'NO_CANDIDATES';
      const err = new Error(`AI generated response was empty or blocked by safety filters (${finishReason}).`);
      err.code = 'AI_EMPTY_RESPONSE';
      err.durationMs = durationMs;
      throw err;
    }

    const replyText = candidate.content.parts[0].text.trim();
    const tokensUsed = data.usageMetadata?.totalTokenCount || 0;

    return {
      replyText,
      model,
      tokensUsed,
      durationMs,
      provider: 'google-gemini'
    };
  } catch (err) {
    clearTimeout(timeoutId);
    if (err.name === 'AbortError') {
      const timeoutErr = new Error(`AI generation request timed out after ${timeoutMs / 1000} seconds.`);
      timeoutErr.code = 'AI_TIMEOUT';
      timeoutErr.statusCode = 504;
      timeoutErr.durationMs = Date.now() - startTime;
      throw timeoutErr;
    }
    err.durationMs = err.durationMs || (Date.now() - startTime);
    throw err;
  }
}

/**
 * Call OpenAI API (alternative real AI provider)
 */
async function callOpenAI({ prompt, apiKey, model = 'gpt-4o-mini', timeoutMs = 15000, baseUrl }) {
  const startTime = Date.now();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const endpointBase = baseUrl || 'https://api.openai.com';
  const url = `${endpointBase}/v1/chat/completions`;

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: 'You are an expert customer relations assistant crafting official business replies.' },
          { role: 'user', content: prompt }
        ],
        temperature: 0.7,
        max_tokens: 500
      }),
      signal: controller.signal
    });

    clearTimeout(timeoutId);
    const durationMs = Date.now() - startTime;

    if (!response.ok) {
      const errBody = await response.json().catch(() => ({}));
      const rawMsg = errBody.error?.message || `HTTP ${response.status} ${response.statusText}`;
      const safeMsg = sanitizeSecrets(rawMsg);

      const error = new Error(safeMsg);
      error.status = response.status;

      if (response.status === 429) {
        error.code = 'AI_RATE_LIMIT';
        error.message = 'OpenAI rate limit exceeded. Please wait a moment before trying again.';
      } else if (response.status === 401 || response.status === 403) {
        error.code = 'AI_AUTH_FAILED';
        error.message = 'OpenAI authentication failed. Verify that your OPENAI_API_KEY is active.';
      } else {
        error.code = 'AI_PROVIDER_ERROR';
        error.message = `OpenAI provider error: ${safeMsg}`;
      }
      error.durationMs = durationMs;
      throw error;
    }

    const data = await response.json();
    const replyText = data.choices?.[0]?.message?.content?.trim();

    if (!replyText) {
      const err = new Error('OpenAI returned an empty response.');
      err.code = 'AI_EMPTY_RESPONSE';
      err.durationMs = durationMs;
      throw err;
    }

    const tokensUsed = data.usage?.total_tokens || 0;

    return {
      replyText,
      model,
      tokensUsed,
      durationMs,
      provider: 'openai'
    };
  } catch (err) {
    clearTimeout(timeoutId);
    if (err.name === 'AbortError') {
      const timeoutErr = new Error(`AI generation request timed out after ${timeoutMs / 1000} seconds.`);
      timeoutErr.code = 'AI_TIMEOUT';
      timeoutErr.statusCode = 504;
      timeoutErr.durationMs = Date.now() - startTime;
      throw timeoutErr;
    }
    err.durationMs = err.durationMs || (Date.now() - startTime);
    throw err;
  }
}

/**
 * Main AI reply generation dispatcher.
 * Selects configured provider, validates credentials, logs execution into AiGenerationLog,
 * and enforces strict error resilience without crashing.
 */
async function generateAIReply({ review, business, settings = {}, options = {} }) {
  const startTime = Date.now();
  const prompt = buildPrompt({ review, business, settings });
  const sanitizedPrompt = sanitizeSecrets(prompt);

  const geminiKey = options.apiKey || process.env.GEMINI_API_KEY;
  const openaiKey = options.openAiKey || process.env.OPENAI_API_KEY;

  const isGeminiConfigured = Boolean(
    geminiKey &&
    geminiKey !== 'your_gemini_api_key_here' &&
    geminiKey.trim().length > 10
  );

  const isOpenAiConfigured = Boolean(
    openaiKey &&
    openaiKey !== 'your_openai_api_key_here' &&
    openaiKey.trim().length > 10
  );

  // Preferred model from business settings
  const rawModel = settings?.aiModel || 'gemini-3.5-flash-lite';
  const allowedModels = new Set([
    'gemini-3.5-flash-lite',
    'gemini-3.5-flash',
    'gpt-4o-mini',
    'gpt-4o'
  ]);
  const preferredModel = allowedModels.has(rawModel) ? rawModel : 'gemini-3.5-flash-lite';
  const isOpenAiModel = preferredModel.startsWith('gpt-');

  // Verify that an actual AI provider is configured
  if (!isGeminiConfigured && !isOpenAiConfigured) {
    const durationMs = Date.now() - startTime;
    const errorMsg = 'AI provider is not configured. Please set a valid GEMINI_API_KEY (or OPENAI_API_KEY) in server environment variables.';

    // Log the configuration failure in AiGenerationLog
    try {
      const AiGenerationLog = mongoose.model('AiGenerationLog');
      await AiGenerationLog.create({
        reviewId: review._id,
        businessId: review.businessId?._id || review.businessId,
        promptUsed: sanitizedPrompt,
        aiResponse: '',
        model: preferredModel,
        tokensUsed: 0,
        durationMs,
        status: 'error',
        errorMessage: errorMsg
      });
    } catch (logErr) {
      console.warn('Could not write AiGenerationLog for unconfigured AI:', logErr.message);
    }

    const err = new Error(errorMsg);
    err.code = 'AI_CONFIG_MISSING';
    err.statusCode = 503;
    throw err;
  }

  let result = null;
  let executionError = null;

  try {
    if (isOpenAiModel && isOpenAiConfigured) {
      result = await callOpenAI({
        prompt,
        apiKey: openaiKey,
        model: preferredModel,
        timeoutMs: options.timeoutMs || 15000,
        baseUrl: options.baseUrl || process.env.OPENAI_API_BASE_URL
      });
    } else if (isGeminiConfigured) {
      result = await callGemini({
        prompt,
        apiKey: geminiKey,
        model: preferredModel,
        timeoutMs: options.timeoutMs || 15000,
        baseUrl: options.baseUrl || process.env.GEMINI_API_BASE_URL
      });
    } else if (isOpenAiConfigured) {
      result = await callOpenAI({
        prompt,
        apiKey: openaiKey,
        model: 'gpt-4o-mini',
        timeoutMs: options.timeoutMs || 15000,
        baseUrl: options.baseUrl || process.env.OPENAI_API_BASE_URL
      });
    } else {
      throw new Error('No matching configured AI provider found.');
    }
  } catch (err) {
    executionError = err;
  }

  const durationMs = Date.now() - startTime;

  // Persist execution result into AiGenerationLog
  try {
    const AiGenerationLog = mongoose.model('AiGenerationLog');
    await AiGenerationLog.create({
      reviewId: review._id,
      businessId: review.businessId?._id || review.businessId,
      promptUsed: sanitizedPrompt,
      aiResponse: result ? result.replyText : '',
      model: result ? result.model : preferredModel,
      tokensUsed: result ? result.tokensUsed : 0,
      durationMs: result ? result.durationMs : durationMs,
      status: executionError ? 'error' : 'success',
      errorMessage: executionError ? sanitizeSecrets(executionError.message) : undefined
    });
  } catch (logErr) {
    console.warn('Failed to persist AiGenerationLog record:', logErr.message);
  }

  if (executionError) {
    // Map to appropriate HTTP status codes
    const statusMap = {
      AI_CONFIG_MISSING: 503,
      AI_AUTH_FAILED: 400,
      AI_RATE_LIMIT: 429,
      AI_TIMEOUT: 504,
      AI_EMPTY_RESPONSE: 502,
      AI_PROVIDER_ERROR: 502
    };
    executionError.statusCode = statusMap[executionError.code] || executionError.status || 500;
    throw executionError;
  }

  return {
    replyText: result.replyText,
    model: result.model,
    tokensUsed: result.tokensUsed,
    durationMs: result.durationMs,
    provider: result.provider,
    status: 'success',
    promptUsed: sanitizedPrompt
  };
}

module.exports = {
  generateAIReply,
  callGemini,
  callOpenAI,
  buildPrompt,
  sanitizeSecrets
};
