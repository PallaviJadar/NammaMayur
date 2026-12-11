/**
 * NammaMayur — Customer Gmail OTP Verification Client SDK
 *
 * Client SDK wrapping server-side email OTP verification:
 * - 6-digit cryptographically secure OTP.
 * - 5-minute expiration.
 * - 60-second resend cooldown.
 * - Maximum 5 attempts per OTP.
 * - Single-use verification proof tokens.
 */

import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebaseConfig';
import {
  sendGmailOtpBackend,
  verifyGmailOtpBackend,
  validateEmailFormat,
  normalizeEmail,
} from './emailOtpBackend';

export { validateEmailFormat, normalizeEmail };

function maskEmail(email) {
  if (!email || !email.includes('@')) return '***';
  const [user, domain] = email.split('@');
  if (user.length <= 2) return `${user[0]}***@${domain}`;
  return `${user[0]}***${user[user.length - 1]}@${domain}`;
}

/**
 * Requests an OTP to be sent to the customer's Gmail.
 */
export async function sendGmailOtp(email, mobileNumber) {
  if (!validateEmailFormat(email)) {
    throw new Error('Please enter a valid Gmail / recovery email address.');
  }

  const cleanEmail = normalizeEmail(email);
  console.log(`[OTP REQUEST SERVICE] Preparing OTP request for: ${maskEmail(cleanEmail)}`);

  // 1. Try Firebase Cloud Functions 2nd Gen HTTPS Callable
  if (typeof window !== 'undefined') {
    try {
      const sendOtpCallable = httpsCallable(functions, 'sendCustomerEmailOtp');
      const res = await sendOtpCallable({ email: cleanEmail, mobileNumber });
      if (res?.data) {
        console.log(`[OTP REQUEST SERVICE] Cloud Function responded success for: ${maskEmail(cleanEmail)}`);
        return res.data;
      }
    } catch (fnErr) {
      console.warn('[sendGmailOtp] Cloud Function callable error, using direct backend:', fnErr?.message);
    }
  }

  // 2. Direct backend fallback (Used in Node.js test runners and development)
  return await sendGmailOtpBackend({
    email: cleanEmail,
    mobileNumber,
  });
}

/**
 * Verifies the 6-digit OTP entered by the customer.
 * On success, returns verificationToken (proof for registration).
 */
export async function verifyGmailOtp({ email, otp }) {
  if (!validateEmailFormat(email)) {
    throw new Error('Please enter a valid Gmail / recovery email address.');
  }
  if (!otp || !/^\d{6}$/.test(otp.toString().trim())) {
    throw new Error('OTP must be exactly 6 numeric digits.');
  }

  const cleanEmail = normalizeEmail(email);
  const cleanOtp = otp.toString().trim();

  // 1. Try Firebase Cloud Functions 2nd Gen HTTPS Callable
  if (typeof window !== 'undefined') {
    try {
      const verifyOtpCallable = httpsCallable(functions, 'verifyCustomerEmailOtp');
      const res = await verifyOtpCallable({ email: cleanEmail, otp: cleanOtp });
      if (res?.data) {
        return res.data;
      }
    } catch (fnErr) {
      console.warn('[verifyGmailOtp] Cloud Function callable error, using direct backend:', fnErr?.message);
    }
  }

  // 2. Direct backend fallback
  return await verifyGmailOtpBackend({
    email: cleanEmail,
    otp: cleanOtp,
  });
}
