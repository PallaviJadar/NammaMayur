/**
 * NammaMayur — Admin Production Sound & Audio Alert Engine
 * 
 * Provides:
 * - Multi-tier audio alert system: CRITICAL (continuous repeat), NORMAL (single chime), CANCELLATION (urgent triple chime), OTP_SUCCESS (sweet arpeggio)
 * - 100% Platform-safe Web Audio API & Synth fallback
 * - Strict Autoplay / Browser Intervention compliance (zero AudioContext or Vibration console errors)
 * - Haptic/Vibration pattern triggering
 * - Background-safe audio context handling
 */

let Platform = { OS: 'web' };
let Vibration = { vibrate: () => {}, cancel: () => {} };
try {
  const rn = require('react-native');
  if (rn?.Platform) Platform = rn.Platform;
  if (rn?.Vibration) Vibration = rn.Vibration;
} catch (e) {}

let NativeAudio = null;
if (Platform.OS !== 'web') {
  try {
    const expoAv = require('expo-av');
    NativeAudio = expoAv?.Audio || expoAv?.default?.Audio || expoAv;
  } catch (e) {}
}

class SoundManager {
  constructor() {
    this.sound = null;
    this.webAudio = null;
    this.audioCtx = null;
    this.synthLoopInterval = null;
    this.vibrationInterval = null;
    this.isAlertPlaying = false;
    this.isUnlocked = false;
    this.soundEnabled = true;
    this.hapticEnabled = true;
    this.hasUserInteracted = false;
    this.pendingAlertOnGesture = false;
    this.playedNotificationIds = new Set();
    this.alertSessionId = 0;

    // Auto-unlock Web Audio context on any user interaction
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const unlock = () => {
        this.hasUserInteracted = true;
        this.unlockAudio();
        if (this.pendingAlertOnGesture && this.isAlertPlaying) {
          this.pendingAlertOnGesture = false;
          this.startWebAlertLoop();
        }
      };
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('click', unlock, { passive: true });
      window.addEventListener('touchstart', unlock, { passive: true });
      window.addEventListener('keydown', unlock, { passive: true });
    }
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
    if (this.playedNotificationIds.size > 1000) {
      const iter = this.playedNotificationIds.values();
      for (let i = 0; i < 200; i++) {
        const val = iter.next().value;
        if (val) this.playedNotificationIds.delete(val);
      }
    }
  }

  hasUserGesture() {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return true;
    if (this.hasUserInteracted) return true;
    if (typeof window.navigator !== 'undefined' && window.navigator?.userActivation?.hasBeenActive) {
      this.hasUserInteracted = true;
      return true;
    }
    return false;
  }

  setPreferences({ soundEnabled = true, hapticEnabled = true }) {
    this.soundEnabled = !!soundEnabled;
    this.hapticEnabled = !!hapticEnabled;
  }

  safeVibrate(pattern = [0, 400, 200, 400], loop = false) {
    if (!this.hapticEnabled) return;
    if (Platform.OS !== 'web') {
      try {
        Vibration.vibrate(pattern, loop);
      } catch (e) {}
      return;
    }
    if (typeof window !== 'undefined' && window.navigator && typeof window.navigator.vibrate === 'function') {
      try {
        window.navigator.vibrate(pattern);
      } catch (e) {}
    }
  }

  cancelVibration() {
    if (this.vibrationInterval) {
      clearInterval(this.vibrationInterval);
      this.vibrationInterval = null;
    }
    if (Platform.OS !== 'web') {
      try {
        Vibration.cancel();
      } catch (e) {}
    }
    if (typeof window !== 'undefined' && window.navigator && typeof window.navigator.vibrate === 'function') {
      try {
        window.navigator.vibrate(0);
      } catch (e) {}
    }
  }

  async unlockAudio() {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    if (!this.hasUserGesture()) return;

    try {
      if (!this.audioCtx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) {
          this.audioCtx = new AudioContextClass();
        }
      }
      if (this.audioCtx) {
        if (this.audioCtx.state === 'suspended') {
          await this.audioCtx.resume().catch(() => {});
        }
        if (this.audioCtx.state === 'running') {
          const buffer = this.audioCtx.createBuffer(1, 1, 22050);
          const source = this.audioCtx.createBufferSource();
          source.buffer = buffer;
          source.connect(this.audioCtx.destination);
          source.start(0);
          this.isUnlocked = true;
        }
      }
    } catch (e) {
      // Autoplay grace
    }
  }

  // Synthesize a loud, high-pitch delivery dispatch chime (A5 -> D6 -> F6 -> A6)
  playWebSynthChime() {
    if (!this.soundEnabled) return;
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    if (!this.hasUserGesture()) return;

    try {
      if (!this.audioCtx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) {
          this.audioCtx = new AudioContextClass();
        }
      }
      if (!this.audioCtx) return;

      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      if (this.audioCtx.state !== 'running') return;

      const ctx = this.audioCtx;
      const now = ctx.currentTime;

      // 4-Tone loud dispatch chime
      const notes = [
        { freq: 880, start: 0.00, dur: 0.12 },  // A5 (880 Hz)
        { freq: 1174, start: 0.12, dur: 0.12 }, // D6 (1174 Hz)
        { freq: 1396, start: 0.24, dur: 0.14 }, // F6 (1396 Hz)
        { freq: 1760, start: 0.38, dur: 0.40 }, // A6 (1760 Hz piercing tone)
      ];

      notes.forEach(({ freq, start, dur }) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'triangle'; // rich, piercing & audible
        osc.frequency.setValueAtTime(freq, now + start);

        gain.gain.setValueAtTime(0.001, now + start);
        gain.gain.linearRampToValueAtTime(0.7, now + start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + start);
        osc.stop(now + start + dur + 0.05);
      });
    } catch (e) {
      // Audio synth silent fallback
    }
  }

  // Urgent cancellation / rejection sound (Descending low minor alarm)
  playCancellationChime() {
    if (!this.soundEnabled) return;
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    if (!this.hasUserGesture()) return;

    try {
      if (!this.audioCtx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) this.audioCtx = new AudioContextClass();
      }
      if (!this.audioCtx) return;
      if (this.audioCtx.state === 'suspended') this.audioCtx.resume().catch(() => {});
      if (this.audioCtx.state !== 'running') return;

      const ctx = this.audioCtx;
      const now = ctx.currentTime;
      const notes = [
        { freq: 659, start: 0.0, dur: 0.15 }, // E5
        { freq: 523, start: 0.15, dur: 0.15 }, // C5
        { freq: 440, start: 0.30, dur: 0.35 }, // A4
      ];
      notes.forEach(({ freq, start, dur }) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now + start);
        gain.gain.setValueAtTime(0.5, now + start);
        gain.gain.exponentialRampToValueAtTime(0.01, now + start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + start);
        osc.stop(now + start + dur);
      });
    } catch (e) {}
  }

  // Sweet success chime for verified OTP / trip start
  playOtpSuccessChime() {
    if (!this.soundEnabled) return;
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    if (!this.hasUserGesture()) return;

    try {
      if (!this.audioCtx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) this.audioCtx = new AudioContextClass();
      }
      if (!this.audioCtx) return;
      if (this.audioCtx.state === 'suspended') this.audioCtx.resume().catch(() => {});
      if (this.audioCtx.state !== 'running') return;

      const ctx = this.audioCtx;
      const now = ctx.currentTime;
      const notes = [
        { freq: 523, start: 0.00, dur: 0.1 }, // C5
        { freq: 659, start: 0.10, dur: 0.1 }, // E5
        { freq: 784, start: 0.20, dur: 0.1 }, // G5
        { freq: 1046, start: 0.30, dur: 0.25 }, // C6
      ];
      notes.forEach(({ freq, start, dur }) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + start);
        gain.gain.setValueAtTime(0.5, now + start);
        gain.gain.exponentialRampToValueAtTime(0.01, now + start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + start);
        osc.stop(now + start + dur);
      });
    } catch (e) {}
  }

  startWebAlertLoop() {
    if (!this.soundEnabled || !this.isAlertPlaying) return;

    // 1. Play immediate synth chime
    this.playWebSynthChime();

    // 2. Repeat chime continuously every 1.5s
    if (this.synthLoopInterval) clearInterval(this.synthLoopInterval);
    this.synthLoopInterval = setInterval(() => {
      if (this.isAlertPlaying && this.soundEnabled && this.hasUserGesture()) {
        this.playWebSynthChime();
      } else if (!this.isAlertPlaying) {
        clearInterval(this.synthLoopInterval);
        this.synthLoopInterval = null;
      }
    }, 1500);

    // 3. Layer local audio file if available
    try {
      const ringAsset = require('../assets/sounds/ring.wav');
      const audioSrc = typeof ringAsset === 'string'
        ? ringAsset
        : (ringAsset?.default || ringAsset?.uri || '/assets/sounds/ring.wav');

      this.webAudio = new window.Audio(audioSrc);
      this.webAudio.loop = true;
      this.webAudio.volume = 1.0;
      const playPromise = this.webAudio.play();
      if (playPromise && playPromise.catch) {
        playPromise.catch(() => {});
      }
    } catch (e) {}
  }

  /**
   * Continuous order alert loop for CRITICAL events
   */
  async playOrderAlert() {
    if (this.isAlertPlaying) return;
    this.isAlertPlaying = true;
    const sessionId = ++this.alertSessionId;

    // Preemptively cancel existing vibration & clean any stale sound instance
    this.cancelVibration();
    if (this.sound) {
      const oldSound = this.sound;
      this.sound = null;
      try { await oldSound.stopAsync(); } catch (e) {}
      try { await oldSound.unloadAsync(); } catch (e) {}
    }

    if (this.hapticEnabled) {
      this.safeVibrate([0, 1000, 500, 1000, 500], true);
      if (this.vibrationInterval) clearInterval(this.vibrationInterval);
      this.vibrationInterval = setInterval(() => {
        if (this.isAlertPlaying && this.hapticEnabled) {
          this.safeVibrate([0, 1000, 500, 1000, 500], true);
        } else {
          if (this.vibrationInterval) {
            clearInterval(this.vibrationInterval);
            this.vibrationInterval = null;
          }
        }
      }, 3000);
    }

    if (Platform.OS === 'web') {
      if (!this.hasUserGesture()) {
        // Queue alert so it starts the moment user clicks/taps anywhere on the screen
        this.pendingAlertOnGesture = true;
        return;
      }

      await this.unlockAudio();
      if (this.isAlertPlaying && this.alertSessionId === sessionId) {
        this.startWebAlertLoop();
      }
      return;
    }

    // Native Expo-AV (iOS / Android)
    if (NativeAudio && this.soundEnabled) {
      try {
        try {
          await NativeAudio.setAudioModeAsync({
            playsInSilentModeIOS: true,
            staysActiveInBackground: true,
            shouldDuckAndroid: true,
            playThroughEarpieceAndroid: false,
          });
        } catch (modeErr) {
          console.log('[SoundManager] setAudioModeAsync notice:', modeErr?.message);
        }

        if (!this.isAlertPlaying || this.alertSessionId !== sessionId) {
          return;
        }

        const ringAsset = require('../assets/sounds/ring.wav');
        const { sound } = await NativeAudio.Sound.createAsync(
          ringAsset,
          { shouldPlay: true, isLooping: true, volume: 1.0 }
        );

        if (!this.isAlertPlaying || this.alertSessionId !== sessionId) {
          // If stopped while createAsync was in-flight, immediately stop & unload
          try { await sound.stopAsync(); } catch (e) {}
          try { await sound.unloadAsync(); } catch (e) {}
          return;
        }

        this.sound = sound;
      } catch (error) {
        console.log('[SoundManager] Error playing native alert sound:', error);
      }
    }
  }

  async testSound() {
    this.hasUserInteracted = true;
    await this.unlockAudio();
    if (Platform.OS === 'web') {
      this.playWebSynthChime();
      return;
    }
    await this.playNotification();
  }

  async playNotification(notificationId) {
    if (notificationId) {
      if (this.hasPlayedNotification(notificationId)) {
        return false;
      }
      this.markNotificationPlayed(notificationId);
    }

    if (this.hapticEnabled) {
      this.safeVibrate([0, 400, 200, 400], false);
    }

    if (!this.soundEnabled) return false;
    try {
      if (Platform.OS === 'web') {
        this.playWebSynthChime();
        return true;
      }

      if (NativeAudio) {
        const { sound } = await NativeAudio.Sound.createAsync(
          require('../assets/sounds/ring.wav'),
          { shouldPlay: true }
        );
        sound.setOnPlaybackStatusUpdate((status) => {
          if (status.didJustFinish) {
            sound.unloadAsync();
          }
        });
      }
      return true;
    } catch (error) {
      console.log('[SoundManager] Error playing notification sound:', error);
      return false;
    }
  }

  async stopSound() {
    this.alertSessionId++;
    this.isAlertPlaying = false;
    this.pendingAlertOnGesture = false;

    if (this.synthLoopInterval) {
      clearInterval(this.synthLoopInterval);
      this.synthLoopInterval = null;
    }

    this.cancelVibration();

    if (Platform.OS === 'web' && this.webAudio) {
      try {
        this.webAudio.pause();
        this.webAudio.currentTime = 0;
      } catch (e) {}
      this.webAudio = null;
    }

    if (this.sound) {
      const soundToStop = this.sound;
      this.sound = null;
      try {
        await soundToStop.stopAsync();
      } catch (e) {}
      try {
        await soundToStop.unloadAsync();
      } catch (e) {}
    }
  }

  _setNativeAudioForTesting(audio, platform, vibration) {
    if (audio !== undefined) NativeAudio = audio;
    if (platform !== undefined) Platform = platform;
    if (vibration !== undefined) Vibration = vibration;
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
  module.exports.SoundManager = SoundManager;
}
