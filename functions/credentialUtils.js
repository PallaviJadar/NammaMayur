/**
 * NammaMayur — Production Server-Side Credential Hashing & Verification Utilities
 * 
 * Uses PBKDF2 with HMAC-SHA256 (10,000 iterations, 32-byte key, 16-byte random salt).
 * Implements constant-time comparison to prevent timing attacks.
 */

const crypto = require('crypto');

const PBKDF2_ITERATIONS = 10000;
const PBKDF2_KEYLEN = 32; // 256 bits
const PBKDF2_DIGEST = 'sha256';

/**
 * Validates that PIN is strictly 4 numeric digits and not '0000'.
 */
function validateFourDigitPin(pin) {
  if (!pin) return false;
  const pinStr = pin.toString().trim();
  if (!/^\d{4}$/.test(pinStr)) return false;
  if (pinStr === '0000') return false; // Rejected weak PIN
  return true;
}

/**
 * Validates 10-digit Indian mobile number.
 */
function validateMobileNumber(phone) {
  if (!phone) return false;
  const cleaned = phone.toString().replace(/\D/g, '');
  return cleaned.length === 10;
}

/**
 * Generates a cryptographically secure 16-byte random salt as hex.
 */
function generateSalt() {
  return crypto.randomBytes(16).toString('hex');
}

/**
 * Computes salted PBKDF2 hash of a 4-digit PIN.
 */
function hashPin(pin, salt) {
  if (!validateFourDigitPin(pin)) {
    throw new Error('PIN must be exactly 4 numeric digits and cannot be 0000.');
  }
  if (!salt || typeof salt !== 'string') {
    throw new Error('Valid salt is required for PIN hashing.');
  }
  const derivedKey = crypto.pbkdf2Sync(
    pin.toString().trim(),
    salt,
    PBKDF2_ITERATIONS,
    PBKDF2_KEYLEN,
    PBKDF2_DIGEST
  );
  return derivedKey.toString('hex');
}

/**
 * Constant-time comparison between provided PIN and stored hash.
 */
function verifyPin(pin, storedHash, storedSalt) {
  if (!validateFourDigitPin(pin) || !storedHash || !storedSalt) {
    return false;
  }
  try {
    const computedHash = hashPin(pin, storedSalt);
    const bufA = Buffer.from(computedHash, 'hex');
    const bufB = Buffer.from(storedHash, 'hex');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch (err) {
    return false;
  }
}

module.exports = {
  validateFourDigitPin,
  validateMobileNumber,
  generateSalt,
  hashPin,
  verifyPin,
  PBKDF2_ITERATIONS,
  PBKDF2_DIGEST,
};
