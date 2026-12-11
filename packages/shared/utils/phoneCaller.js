let Platform = { OS: 'web' };
let Linking = null;
let Alert = null;
try {
  const RN = require('react-native');
  if (RN) {
    Platform = RN.Platform || Platform;
    Linking = RN.Linking || Linking;
    Alert = RN.Alert || Alert;
  }
} catch (e) {}

/**
 * Universal Phone Call Action Helper
 * Safely triggers platform dialer or handles missing/invalid phone numbers.
 *
 * @param {string} phoneNumber - Raw phone number string
 * @param {string} [contactName='Contact'] - Optional name for error dialogs
 * @returns {Promise<boolean>}
 */
async function initiatePhoneCall(phoneNumber, contactName = 'Contact') {
  if (!phoneNumber) {
    showMissingPhoneNotice(contactName);
    return false;
  }

  const cleanDigits = String(phoneNumber).replace(/\D/g, '');
  if (cleanDigits.length < 10) {
    showMissingPhoneNotice(contactName);
    return false;
  }

  const telUrl = `tel:${cleanDigits.length === 10 ? '+91' + cleanDigits : cleanDigits}`;

  try {
    if (Platform && Platform.OS === 'web') {
      if (typeof window !== 'undefined') {
        window.location.href = telUrl;
        return true;
      }
    }

    if (Linking && typeof Linking.canOpenURL === 'function') {
      const canOpen = await Linking.canOpenURL(telUrl);
      if (canOpen) {
        await Linking.openURL(telUrl);
        return true;
      }
    }

    if (Platform && Platform.OS === 'web' && typeof window !== 'undefined') {
      window.location.href = telUrl;
      return true;
    }
    showDialerError(cleanDigits);
    return false;
  } catch (err) {
    console.warn('[initiatePhoneCall] notice:', err?.message);
    if (typeof window !== 'undefined') {
      window.location.href = telUrl;
      return true;
    }
    showDialerError(cleanDigits);
    return false;
  }
}

function showMissingPhoneNotice(name) {
  const msg = `No phone number is registered for ${name}.`;
  if (typeof window !== 'undefined' && typeof alert === 'function') {
    alert(msg);
  } else if (Alert && typeof Alert.alert === 'function') {
    Alert.alert('Phone Unavailable', msg);
  }
}

function showDialerError(phone) {
  const msg = `Could not launch dialer automatically. You can dial +91 ${phone.slice(-10)} directly.`;
  if (typeof window !== 'undefined' && typeof alert === 'function') {
    alert(msg);
  } else if (Alert && typeof Alert.alert === 'function') {
    Alert.alert('Dialer Notice', msg);
  }
}

module.exports = {
  initiatePhoneCall,
};
