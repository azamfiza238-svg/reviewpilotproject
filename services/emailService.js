const nodemailer = require('nodemailer');

let cachedTransporter = null;
let isEtherealTransporter = false;
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[character]));

/**
 * Check if real SMTP credentials are configured in .env
 */
function isSmtpConfigured() {
  return Boolean(
    process.env.SMTP_HOST &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASS &&
    process.env.SMTP_USER !== 'your_email@gmail.com'
  );
}

/**
 * Create or return a cached Nodemailer transporter.
 * Uses configured SMTP in production/when provided, or falls back to Ethereal test SMTP in development.
 */
async function getTransporter() {
  if (cachedTransporter) {
    return { transporter: cachedTransporter, isEthereal: isEtherealTransporter };
  }

  if (isSmtpConfigured()) {
    const port = Number(process.env.SMTP_PORT) || 587;
    cachedTransporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });
    isEtherealTransporter = false;
    return { transporter: cachedTransporter, isEthereal: false };
  }

  // Development fallback: create an Ethereal test account so emails can be previewed in browser
  if (process.env.NODE_ENV !== 'production') {
    const testAccount = await Promise.race([
      nodemailer.createTestAccount(),
      new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Ethereal account initialization timed out')), 8000);
      })
    ]);
    cachedTransporter = nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass
      }
    });
    isEtherealTransporter = true;
    console.log(`[Email Service] Ethereal test inbox initialized (${testAccount.user})`);
    return { transporter: cachedTransporter, isEthereal: true };
  }

  return { transporter: null, isEthereal: false };
}

/**
 * Core email sender with graceful error handling.
 */
async function sendEmail({ to, subject, text, html }) {
  try {
    const { transporter, isEthereal } = await getTransporter();
    if (!transporter) {
      console.warn('[Email Service] SMTP not configured. Skipping email to:', to);
      return { sent: false, reason: 'SMTP_NOT_CONFIGURED' };
    }

    const from = process.env.EMAIL_FROM || `"ReviewPilot" <${process.env.SMTP_USER || 'no-reply@reviewpilot.app'}>`;

    const info = await Promise.race([
      transporter.sendMail({
        from,
        to,
        subject,
        text,
        html
      }),
      new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Email delivery timed out')), 12000);
      })
    ]);

    const previewUrl = isEthereal ? nodemailer.getTestMessageUrl(info) : null;
    if (previewUrl) {
      console.log(`[Email Service] Preview URL for ${to}: ${previewUrl}`);
    } else {
      console.log(`[Email Service] Email sent to ${to} (messageId: ${info.messageId})`);
    }

    return {
      sent: true,
      messageId: info.messageId,
      previewUrl
    };
  } catch (err) {
    console.error('[Email Service] Failed to send email:', err.message);
    return { sent: false, error: err.message };
  }
}

/**
 * Send Welcome + Email Verification email after user registration
 */
async function sendWelcomeAndVerificationEmail({ to, name, verificationUrl, verificationToken }) {
  const safeName = name || 'there';
  const subject = 'Welcome to ReviewPilot — Verify Your Email';

  const text = [
    `Hi ${safeName},`,
    '',
    'Welcome to ReviewPilot! Please verify your email address by opening the link below:',
    verificationUrl,
    '',
    `Verification Token: ${verificationToken}`,
    '',
    'If you did not create this account, you can safely ignore this email.'
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; background: #0f1221; color: #e8eaf0; border-radius: 12px;">
      <h2 style="margin-top: 0; color: #00d4aa;">Welcome to ReviewPilot!</h2>
      <p>Hi ${safeName},</p>
      <p>Thanks for registering. Please verify your email address to activate your account security features.</p>
      <p style="margin: 24px 0;">
        <a href="${verificationUrl}" style="display: inline-block; padding: 12px 24px; background: #00d4aa; color: #0f1221; text-decoration: none; font-weight: bold; border-radius: 8px;">
          Verify Email Address
        </a>
      </p>
      <p style="font-size: 13px; color: #9ca3af;">
        Or copy this verification link into your browser:<br />
        <span style="color: #e8eaf0; word-break: break-all;">${verificationUrl}</span>
      </p>
      <hr style="border: none; border-top: 1px solid #2e3248; margin: 20px 0;" />
      <p style="font-size: 12px; color: #9ca3af; margin-bottom: 0;">
        If you didn't sign up for ReviewPilot, you can safely ignore this email.
      </p>
    </div>
  `;

  return sendEmail({ to, subject, text, html });
}

/**
 * Send Password Reset email for Forgot Password flow
 */
async function sendPasswordResetEmail({ to, name, resetUrl, resetToken }) {
  const safeName = name || 'there';
  const subject = 'ReviewPilot — Password Reset Request';

  const text = [
    `Hi ${safeName},`,
    '',
    'We received a request to reset your ReviewPilot password.',
    'Use the reset token below (valid for 15 minutes):',
    resetToken,
    '',
    `Or open: ${resetUrl}`,
    '',
    'If you did not request a password reset, please ignore this email.'
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; background: #0f1221; color: #e8eaf0; border-radius: 12px;">
      <h2 style="margin-top: 0; color: #00d4aa;">Password Reset Request</h2>
      <p>Hi ${safeName},</p>
      <p>We received a request to reset your ReviewPilot password. This token is valid for <strong>15 minutes</strong>.</p>
      <div style="background: #1a1e33; border: 1px solid #2e3248; border-radius: 8px; padding: 14px; margin: 20px 0; font-family: monospace; font-size: 14px; word-break: break-all; color: #00d4aa;">
        ${resetToken}
      </div>
      <p style="font-size: 13px; color: #9ca3af;">
        Paste the token above into the Reset Password form on the login page.
      </p>
      <hr style="border: none; border-top: 1px solid #2e3248; margin: 20px 0;" />
      <p style="font-size: 12px; color: #9ca3af; margin-bottom: 0;">
        If you did not request this, you can safely ignore this email.
      </p>
    </div>
  `;

  return sendEmail({ to, subject, text, html });
}

async function sendGoogleBusinessConnectedEmail({ to, name }) {
  const safeName = name || 'there';
  const appUrl = (process.env.CLIENT_URL || 'http://localhost:3000').split(',')[0].trim();
  const businessesUrl = `${appUrl}/businesses`;
  const subject = 'ReviewPilot — Google Business Profile connected';
  const text = [
    `Hi ${safeName},`,
    '',
    'Your Google account was successfully connected to ReviewPilot.',
    'You can now add a managed Business Profile location and sync its reviews.',
    'Replies are only published to Google after you approve them.',
    '',
    `Manage your locations: ${businessesUrl}`,
    '',
    'If you did not connect this account, disconnect it in ReviewPilot and revoke ReviewPilot access in your Google Account security settings.'
  ].join('\n');
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; background: #0f1221; color: #e8eaf0; border-radius: 12px;">
      <h2 style="margin-top: 0; color: #00d4aa;">Google account connected</h2>
      <p>Hi ${escapeHtml(safeName)},</p>
      <p>Your Google account was successfully connected to ReviewPilot. You can now add a managed Business Profile location and sync its reviews.</p>
      <p>Replies are only published to Google after you approve them.</p>
      <p style="margin: 24px 0;">
        <a href="${escapeHtml(businessesUrl)}" style="display: inline-block; padding: 12px 24px; background: #00d4aa; color: #0f1221; text-decoration: none; font-weight: bold; border-radius: 8px;">
          Manage business locations
        </a>
      </p>
      <p style="font-size: 12px; color: #9ca3af;">If you did not connect this account, disconnect it in ReviewPilot and revoke ReviewPilot access in your Google Account security settings.</p>
    </div>
  `;
  return sendEmail({ to, subject, text, html });
}

async function sendGoogleBusinessDisconnectedEmail({ to, name, businessName }) {
  const safeName = name || 'there';
  const appUrl = (process.env.CLIENT_URL || 'http://localhost:3000').split(',')[0].trim();
  const businessesUrl = `${appUrl}/businesses`;
  const subject = 'ReviewPilot — Google Business Profile disconnected';
  const scopeNote = businessName
    ? `Your Google Business Profile connection for "${businessName}" has been disconnected from ReviewPilot.`
    : 'Your Google Business Profile connection has been disconnected from ReviewPilot.';
  const text = [
    `Hi ${safeName},`,
    '',
    scopeNote,
    'Stored OAuth tokens have been removed and automatic review syncing or reply publishing is paused.',
    '',
    `Reconnect anytime: ${businessesUrl}`,
    '',
    'If you did not perform this action, please sign in to ReviewPilot and review your account security immediately.'
  ].join('\n');
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; background: #0f1221; color: #e8eaf0; border-radius: 12px;">
      <h2 style="margin-top: 0; color: #ffb84d;">Google Business Profile disconnected</h2>
      <p>Hi ${escapeHtml(safeName)},</p>
      <p>${escapeHtml(scopeNote)}</p>
      <p>Stored OAuth tokens have been removed and automatic review syncing or reply publishing is now paused.</p>
      <p style="margin: 24px 0;">
        <a href="${escapeHtml(businessesUrl)}" style="display: inline-block; padding: 12px 24px; background: #00d4aa; color: #0f1221; text-decoration: none; font-weight: bold; border-radius: 8px;">
          Manage Business Connections
        </a>
      </p>
      <p style="font-size: 12px; color: #9ca3af;">If you did not perform this action, please sign in to ReviewPilot and review your account security immediately.</p>
    </div>
  `;
  return sendEmail({ to, subject, text, html });
}

module.exports = {
  isSmtpConfigured,
  sendEmail,
  sendWelcomeAndVerificationEmail,
  sendPasswordResetEmail,
  sendGoogleBusinessConnectedEmail,
  sendGoogleBusinessDisconnectedEmail
};
