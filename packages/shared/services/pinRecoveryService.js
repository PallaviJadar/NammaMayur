/**
 * NammaMayur — Customer PIN Recovery Service (Client SDK)
 *
 * Security Architecture:
 * - ONE customer = ONE Firebase Auth UID.
 * - Client never receives or stores plaintext PINs.
 * - Recovery tokens are cryptographically random and expire after 15 minutes.
 * - Full protection against account enumeration.
 */

import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebaseConfig';
import {
  requestPinRecoveryBackend,
  verifyPinResetTokenBackend,
  completePinResetBackend,
  validateFourDigitPin,
} from './pinRecoveryBackend';

/**
 * Validates recovery email format.
 */
export function validateRecoveryEmail(email) {
  if (!email) return false;
  return /\S+@\S+\.\S+/.test(email.trim());
}

/**
 * Requests PIN recovery link for a customer using their registered recovery email.
 * Enumeration-protected: Returns a generic confirmation message regardless of whether
 * the email exists in the database.
 */
export async function requestCustomerPinRecovery(recoveryEmail) {
  if (!validateRecoveryEmail(recoveryEmail)) {
    throw new Error('Please enter a valid recovery email address.');
  }

  const cleanEmail = recoveryEmail.trim().toLowerCase();
  const originUrl = typeof window !== 'undefined' && window.location?.origin
    ? window.location.origin
    : 'https://your-portfolio-demo.web.app';

  // 1. Try Firebase Cloud Functions 2nd Gen HTTPS Callable
  if (typeof window !== 'undefined') {
    try {
      const recoverCallable = httpsCallable(functions, 'requestCustomerPinRecovery');
      const res = await recoverCallable({ recoveryEmail: cleanEmail, originUrl });
      if (res?.data) {
        return res.data;
      }
    } catch (fnErr) {
      console.warn('[requestCustomerPinRecovery] Cloud Function callable error:', fnErr?.message);
    }
  }

  // 2. Direct backend fallback
  return await requestPinRecoveryBackend({
    recoveryEmail: cleanEmail,
    originUrl,
  });
}

/**
 * Verifies that a recovery token is valid and unexpired before rendering the reset form.
 */
export async function verifyCustomerPinResetToken(token) {
  if (!token || !token.trim()) {
    return { valid: false, reason: 'Invalid or missing recovery token.' };
  }

  const cleanToken = token.trim();

  // 1. Try Firebase Cloud Functions 2nd Gen HTTPS Callable
  if (typeof window !== 'undefined') {
    try {
      const verifyCallable = httpsCallable(functions, 'verifyCustomerPinResetToken');
      const res = await verifyCallable({ token: cleanToken });
      if (res?.data) {
        return res.data;
      }
    } catch (fnErr) {
      console.warn('[verifyCustomerPinResetToken] Cloud Function callable error:', fnErr?.message);
    }
  }

  // 2. Direct backend fallback
  return await verifyPinResetTokenBackend(cleanToken);
}

/**
 * Completes customer PIN reset with a new 4-digit PIN.
 * Rejects '0000', non-numeric, or malformed PINs.
 */
export async function completeCustomerPinReset({ token, newPin }) {
  if (!token || !token.trim()) {
    throw new Error('Recovery token is required.');
  }
  if (!validateFourDigitPin(newPin)) {
    throw new Error('PIN must be exactly 4 numeric digits and cannot be 0000.');
  }

  const cleanToken = token.trim();
  const cleanPin = newPin.toString().trim();

  // 1. Try Firebase Cloud Functions 2nd Gen HTTPS Callable
  if (typeof window !== 'undefined') {
    try {
      const resetCallable = httpsCallable(functions, 'completeCustomerPinReset');
      const res = await resetCallable({ token: cleanToken, newPin: cleanPin });
      if (res?.data) {
        return res.data;
      }
    } catch (fnErr) {
      console.warn('[completeCustomerPinReset] Cloud Function callable error:', fnErr?.message);
    }
  }

  // 2. Direct backend fallback
  return await completePinResetBackend({
    token: cleanToken,
    newPin: cleanPin,
  });
}
