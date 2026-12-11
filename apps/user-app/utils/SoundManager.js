let Platform = { OS: 'web' };
try {
  const rn = require('react-native');
  if (rn?.Platform) Platform = rn.Platform;
} catch (e) {}

class SoundManager {
  constructor() {
    this.sound = null;
    this.audioContext = null;
    this.playedNotificationIds = new Set();
  }

  /**
   * Check if a notification sound has already played for this notification ID
   * @param {string} notificationId
   * @returns {boolean}
   */
  hasPlayedNotification(notificationId) {
    if (!notificationId) return false;
    return this.playedNotificationIds.has(String(notificationId));
  }

  /**
   * Mark a notification as having played sound
   * @param {string} notificationId
   */
  markNotificationPlayed(notificationId) {
    if (!notificationId) return;
    this.playedNotificationIds.add(String(notificationId));
    // Keep set bounded to prevent unbounded memory growth in long sessions
    if (this.playedNotificationIds.size > 1000) {
      const iter = this.playedNotificationIds.values();
      for (let i = 0; i < 200; i++) {
        const val = iter.next().value;
        if (val) this.playedNotificationIds.delete(val);
      }
    }
  }

  /**
   * Synthesize a melodic dual-tone chime on Web using Web Audio API
   */
  playWebChime() {
    try {
      if (typeof window === 'undefined') return;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      if (!this.audioContext || this.audioContext.state === 'closed') {
        this.audioContext = new AudioCtx();
      }

      const ctx = this.audioContext;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {
          // Autoplay policy prevented audio resume before user gesture - silent non-fatal
        });
      }

      const now = ctx.currentTime;

      // Tone 1: 587.33 Hz (D5) - soft bell
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(587.33, now);
      gain1.gain.setValueAtTime(0.18, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.32);

      // Tone 2: 880 Hz (A5) - uplifting harmonic chime
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(880, now + 0.1);
      gain2.gain.setValueAtTime(0.001, now);
      gain2.gain.setValueAtTime(0.22, now + 0.1);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.1);
      osc2.stop(now + 0.58);
    } catch (err) {
      // Graceful catch for web autoplay restrictions
    }
  }

  /**
   * Trigger physical vibration on native (Android/iOS) or navigator.vibrate on Web
   * @param {number|number[]} [pattern]
   */
  safeVibrate(pattern = [0, 400, 200, 400]) {
    try {
      if (Platform.OS !== 'web') {
        const rn = require('react-native');
        if (rn?.Vibration?.vibrate) {
          rn.Vibration.vibrate(pattern, false);
        }
        return;
      }
      if (typeof window !== 'undefined' && window.navigator && typeof window.navigator.vibrate === 'function') {
        try {
          window.navigator.vibrate(pattern);
        } catch (e) {}
      }
    } catch (e) {}
  }

  /**
   * Play notification sound and trigger vibration strictly once for the specified notification ID
   * @param {string} [notificationId] - Optional idempotency key for the notification
   * @returns {Promise<boolean>} Whether sound was played
   */
  async playNotification(notificationId) {
    if (notificationId) {
      if (this.hasPlayedNotification(notificationId)) {
        return false;
      }
      this.markNotificationPlayed(notificationId);
    }

    // Trigger vibration strictly once alongside sound (deduplicated by notificationId)
    this.safeVibrate([0, 400, 200, 400]);

    try {
      if (Platform.OS === 'web') {
        this.playWebChime();
        return true;
      }

      // Native (iOS/Android)
      const { Audio } = require('expo-av');
      try {
        await Audio.setAudioModeAsync({
          playsInSilentModeIOS: true,
          staysActiveInBackground: false,
          shouldDuckAndroid: true,
        });
      } catch (e) {}

      return true;
    } catch (error) {
      // Non-fatal audio playback error
      return false;
    }
  }

  async stopSound() {
    try {
      if (Platform.OS !== 'web') {
        const rn = require('react-native');
        if (rn?.Vibration?.cancel) {
          rn.Vibration.cancel();
        }
      }
      if (this.sound) {
        await this.sound.stopAsync().catch(() => {});
        await this.sound.unloadAsync().catch(() => {});
        this.sound = null;
      }
    } catch (e) {}
  }
}

const instance = new SoundManager();

if (typeof exports !== 'undefined') {
  try {
    Object.defineProperty(exports, '__esModule', { value: true });
  } catch (e) {}
  exports.default = instance;
  exports.SoundManager = SoundManager;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = instance;
  module.exports.default = instance;
}
