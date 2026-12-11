/**
 * NammaMayur — Production Transactional Email Transport Adapter
 *
 * Supports multi-provider dispatch:
 * 1. Resend API (HTTP POST https://api.resend.com/emails)
 * 2. Brevo API (HTTP POST https://api.brevo.com/v3/smtp/email)
 * 3. SendGrid API (HTTP POST https://api.sendgrid.com/v3/mail/send)
 * 4. SMTP / Nodemailer (Google Workspace, Gmail App Password, or Custom SMTP Relay)
 *
 * Security & Reliability Guarantees:
 * - Credentials are read exclusively from environment secrets / Secret Manager.
 * - Zero credentials logged or returned in responses.
 * - Returns explicit delivery success/failure (never falsely reports success if dispatch failed).
 * - Generates professional, branded NammaMayur HTML & text templates.
 */

const nodemailer = require('nodemailer');

function getEmailConfig() {
  const provider = (process.env.EMAIL_PROVIDER || 'smtp').toLowerCase().trim();
  const apiKey = (process.env.EMAIL_API_KEY || process.env.RESEND_API_KEY || process.env.BREVO_API_KEY || process.env.SENDGRID_API_KEY || '').trim();
  const fromEmail = (process.env.EMAIL_FROM || 'NammaMayur <no-reply@example.org>').trim();
  const smtpHost = (process.env.EMAIL_SMTP_HOST || 'smtp.gmail.com').trim();
  const smtpPort = parseInt(process.env.EMAIL_SMTP_PORT || '465', 10);
  const smtpUser = (process.env.EMAIL_SMTP_USER || process.env.GMAIL_USER || '').trim();
  const smtpPass = (process.env.EMAIL_SMTP_PASS || process.env.GMAIL_APP_PASSWORD || '').trim();

  return {
    provider,
    apiKey,
    fromEmail,
    smtpHost,
    smtpPort,
    smtpUser,
    smtpPass,
  };
}

/**
 * Builds HTML and plain text email content for OTP Verification.
 */
function buildOtpEmailContent({ otp, expiryMinutes = 5 }) {
  const subject = 'NammaMayur — Verify Your Email';
  const text = `Hello,\n\nYour NammaMayur verification code is:\n\n${otp}\n\nThis code expires in ${expiryMinutes} minutes.\n\nThis verification code was requested during NammaMayur account registration.\n\nDo not share this code with anyone.\n\nIf you did not request this code, you can safely ignore this email.\n\nRegards,\nNammaMayur Team`;

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${subject}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f4f6f8; margin: 0; padding: 24px 12px; color: #1e293b; }
    .container { max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 10px 25px rgba(0,0,0,0.06); }
    .header { background: linear-gradient(135deg, #1B5E20 0%, #2E7D32 100%); padding: 32px 24px; text-align: center; color: #ffffff; }
    .header h1 { margin: 0; font-size: 26px; font-weight: 800; letter-spacing: -0.5px; }
    .content { padding: 32px 28px; }
    .badge { display: inline-block; background: rgba(255,255,255,0.2); padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 600; margin-top: 6px; }
    .otp-box { background: #f0fdf4; border: 2px dashed #22c55e; border-radius: 12px; padding: 20px; text-align: center; margin: 24px 0; }
    .otp-code { font-size: 36px; font-weight: 800; letter-spacing: 8px; color: #15803d; font-family: Consolas, 'Liberation Mono', Menlo, Courier, monospace; }
    .expiry { font-size: 13px; color: #166534; font-weight: 600; margin-top: 8px; }
    .notice-box { background: #fffbeb; border-left: 4px solid #f59e0b; padding: 14px 16px; border-radius: 6px; margin: 20px 0; font-size: 13px; color: #92400e; line-height: 1.5; }
    .footer { background: #f8fafc; padding: 20px; text-align: center; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>🦚 NammaMayur</h1>
      <div class="badge">Customer Account Verification</div>
    </div>
    <div class="content">
      <p style="font-size: 16px; font-weight: 600; margin: 0 0 12px 0;">Hello,</p>
      <p style="font-size: 14px; line-height: 1.6; color: #475569; margin: 0 0 16px 0;">
        This email was requested during your <strong>NammaMayur</strong> account registration. Please enter the following 6-digit verification code in the app to verify your recovery Gmail address:
      </p>
      <div class="otp-box">
        <div class="otp-code">${otp}</div>
        <div class="expiry">⏱️ Expires in ${expiryMinutes} minutes • Single-use only</div>
      </div>
      <div class="notice-box">
        <strong>⚠️ Security Warning:</strong> Never share this OTP with anyone, including NammaMayur delivery riders or support agents.
      </div>
      <p style="font-size: 13px; color: #64748b; margin: 16px 0 0 0; line-height: 1.5;">
        If you did not request this verification code, you can safely ignore this email.
      </p>
      <p style="font-size: 14px; margin-top: 24px; color: #334155;">Warm regards,<br><strong>The NammaMayur Team</strong></p>
    </div>
    <div class="footer">
      © ${new Date().getFullYear()} NammaMayur Multi-Service Platform.<br>
      Automated transactional notification. Please do not reply directly to this email.
    </div>
  </div>
</body>
</html>
  `;

  return { subject, text, html };
}

/**
 * Builds HTML and plain text email content for PIN Recovery Link.
 */
function buildRecoveryEmailContent({ recoveryLink, expiryMinutes = 15 }) {
  const subject = 'NammaMayur — Reset Your 4-Digit PIN';
  const text = `Hello,\n\nWe received a request to reset the 4-digit PIN for your NammaMayur customer account.\n\nClick the link below to reset your PIN:\n${recoveryLink}\n\nThis recovery link expires in ${expiryMinutes} minutes and can only be used once.\n\nIf you did not request a PIN reset, please ignore this email. Your account remains secure.\n\nRegards,\nNammaMayur Team`;

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${subject}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f4f6f8; margin: 0; padding: 24px 12px; color: #1e293b; }
    .container { max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 10px 25px rgba(0,0,0,0.06); }
    .header { background: linear-gradient(135deg, #1B5E20 0%, #2E7D32 100%); padding: 32px 24px; text-align: center; color: #ffffff; }
    .header h1 { margin: 0; font-size: 26px; font-weight: 800; letter-spacing: -0.5px; }
    .content { padding: 32px 28px; }
    .badge { display: inline-block; background: rgba(255,255,255,0.2); padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 600; margin-top: 6px; }
    .btn-container { text-align: center; margin: 28px 0; }
    .btn { display: inline-block; background: #1B5E20; color: #ffffff !important; text-decoration: none; padding: 15px 32px; border-radius: 10px; font-weight: 700; font-size: 16px; box-shadow: 0 4px 12px rgba(27,94,32,0.3); }
    .link-fallback { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; word-break: break-all; font-size: 12px; color: #475569; font-family: monospace; margin-top: 12px; }
    .notice-box { background: #f8fafc; border-left: 4px solid #64748b; padding: 14px 16px; border-radius: 6px; margin: 20px 0; font-size: 13px; color: #475569; line-height: 1.5; }
    .footer { background: #f8fafc; padding: 20px; text-align: center; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>🦚 NammaMayur</h1>
      <div class="badge">Customer Account Security</div>
    </div>
    <div class="content">
      <p style="font-size: 16px; font-weight: 600; margin: 0 0 12px 0;">Hello,</p>
      <p style="font-size: 14px; line-height: 1.6; color: #475569; margin: 0 0 16px 0;">
        We received a request to reset the 4-digit PIN for your <strong>NammaMayur</strong> customer account. Click the button below to set your new 4-digit PIN:
      </p>
      <div class="btn-container">
        <a href="${recoveryLink}" class="btn" target="_blank">Reset 4-Digit PIN</a>
      </div>
      <p style="font-size: 13px; color: #64748b; text-align: center; margin-bottom: 8px;">
        ⏱️ This recovery link expires in ${expiryMinutes} minutes and can only be used once.
      </p>
      <p style="font-size: 12px; color: #94a3b8; text-align: center; margin-top: 0;">
        Or copy and paste this link into your browser:
      </p>
      <div class="link-fallback">${recoveryLink}</div>
      <div class="notice-box">
        <strong>Security Notice:</strong> If you did not request this PIN reset, your account is still secure. You can safely ignore this email.
      </div>
      <p style="font-size: 14px; margin-top: 24px; color: #334155;">Warm regards,<br><strong>The NammaMayur Team</strong></p>
    </div>
    <div class="footer">
      © ${new Date().getFullYear()} NammaMayur Multi-Service Platform.<br>
      Automated transactional notification. Please do not reply directly to this email.
    </div>
  </div>
</body>
</html>
  `;

  return { subject, text, html };
}

/**
 * Dispatches an email using the configured provider.
 */
async function dispatchEmail({ to, subject, text, html }) {
  const config = getEmailConfig();

  if (!to || !/\S+@\S+\.\S+/.test(to.trim())) {
    throw new Error('Invalid recipient email address.');
  }

  const cleanTo = to.trim().toLowerCase();

  // 1. Resend API
  if (config.provider === 'resend' && config.apiKey) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: config.fromEmail,
        to: [cleanTo],
        subject,
        text,
        html,
      }),
    });

    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`Resend email delivery failed (${res.status}): ${errBody}`);
    }
    return { success: true, provider: 'resend' };
  }

  // 2. Brevo API (Sendinblue)
  if (config.provider === 'brevo' && config.apiKey) {
    const fromAddr = config.fromEmail.includes('<') ? config.fromEmail.split('<')[1].replace('>', '').trim() : config.fromEmail;
    const maskedTo = cleanTo.length > 3 ? `${cleanTo[0]}***@${cleanTo.split('@')[1] || ''}` : '***';
    console.log(`[dispatchEmail] Dispatching via Brevo API to recipient: ${maskedTo}`);

    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': config.apiKey,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({
        sender: { email: fromAddr || 'support@example.com', name: 'NammaMayur' },
        to: [{ email: cleanTo }],
        subject,
        textContent: text,
        htmlContent: html,
      }),
    });

    if (!res.ok) {
      const errBody = await res.text();
      console.error(`[dispatchEmail] Brevo API error (${res.status}) for ${maskedTo}: ${errBody}`);
      throw new Error(`Brevo email delivery failed (${res.status}): ${errBody}`);
    }
    const resData = await res.json().catch(() => ({}));
    console.log(`[dispatchEmail] Brevo Accepted HTTP ${res.status}. MessageID: ${resData.messageId} Recipient: ${maskedTo}`);
    return { success: true, provider: 'brevo', messageId: resData.messageId };
  }

  // 3. SendGrid API
  if (config.provider === 'sendgrid' && config.apiKey) {
    const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: cleanTo }] }],
        from: { email: config.fromEmail.includes('<') ? config.fromEmail.split('<')[1].replace('>', '').trim() : config.fromEmail, name: 'NammaMayur' },
        subject,
        content: [
          { type: 'text/plain', value: text },
          { type: 'text/html', value: html },
        ],
      }),
    });

    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`SendGrid email delivery failed (${res.status}): ${errBody}`);
    }
    return { success: true, provider: 'sendgrid' };
  }

  // 4. SMTP / Nodemailer (Default / Fallback)
  if (config.smtpUser && config.smtpPass) {
    const transporter = nodemailer.createTransport({
      host: config.smtpHost,
      port: config.smtpPort,
      secure: config.smtpPort === 465,
      auth: {
        user: config.smtpUser,
        pass: config.smtpPass,
      },
    });

    await transporter.sendMail({
      from: config.fromEmail || config.smtpUser,
      to: cleanTo,
      subject,
      text,
      html,
    });

    return { success: true, provider: 'smtp' };
  }

  // If no live email credentials are configured in Secret Manager / environment:
  // Explicitly fail with a helpful operator configuration notice (never fake success).
  throw new Error('Email provider is not configured. Please set EMAIL_API_KEY (for Resend/Brevo/SendGrid) or EMAIL_SMTP_USER & EMAIL_SMTP_PASS in Google Secret Manager / Functions configuration.');
}

module.exports = {
  dispatchEmail,
  buildOtpEmailContent,
  buildRecoveryEmailContent,
  getEmailConfig,
};
