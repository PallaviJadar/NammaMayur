import { doc, getDoc, setDoc, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebaseConfig';

export const DEFAULT_PLATFORM_SETTINGS = {
  status: 'ACTIVE', // 'ACTIVE' | 'INACTIVE'
  isActive: true,
  mode: 'NORMAL', // 'NORMAL' | 'FORCE_OPEN' | 'FORCE_CLOSED'
  forceStatus: 'NONE', // 'NONE' | 'FORCE_OPEN' | 'FORCE_CLOSED'
  openingTime: '00:00', // Default continuous / 24h open unless explicitly scheduled
  closingTime: '00:00',
  timezone: 'Asia/Kolkata',

  // Customer-facing configuration
  customer: {
    title: "We're Currently Closed",
    message: 'We are currently unavailable. Please come back during our operating hours.',
    reopeningMessage: 'New orders will resume shortly.',
    enabled: true,
  },

  // Rider-facing configuration
  rider: {
    title: 'Fleet Dispatch Paused',
    message: 'The platform is currently offline for new order assignments and ride bookings. Deliveries will resume during operating hours.',
    reopeningMessage: 'New delivery dispatch will resume shortly.',
    enabled: true,
  },

  // Legacy flat fields for complete backwards compatibility
  closedTitle: "We're Currently Closed",
  closedMessage: 'We are currently unavailable. Please come back during our operating hours.',
  reopeningMessage: 'New orders will resume shortly.',
  noticeMessage: '',

  version: 2,
  updatedAt: null,
  updatedBy: 'system',
};

const istFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Kolkata',
  hour12: false,
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
});

/**
 * Calculates current time components strictly in Asia/Kolkata (IST).
 * Never relies on local browser/device timezone.
 */
export function getISTDate(date = new Date()) {
  try {
    const parts = istFormatter.formatToParts(date);
    let hour = 0;
    let minute = 0;
    let second = 0;
    for (const p of parts) {
      if (p.type === 'hour') hour = parseInt(p.value, 10) % 24;
      if (p.type === 'minute') minute = parseInt(p.value, 10);
      if (p.type === 'second') second = parseInt(p.value, 10);
    }
    return {
      hour,
      minute,
      second,
      totalMinutes: hour * 60 + minute,
      timeString: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    };
  } catch (e) {
    // Fallback: UTC + 5:30
    const utcMs = date.getTime() + date.getTimezoneOffset() * 60000;
    const istDate = new Date(utcMs + 5.5 * 3600000);
    const hour = istDate.getHours();
    const minute = istDate.getMinutes();
    const second = istDate.getSeconds();
    return {
      hour,
      minute,
      second,
      totalMinutes: hour * 60 + minute,
      timeString: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    };
  }
}

/**
 * Converts "HH:mm" to total minutes from midnight (0..1439).
 */
export function parseTimeToMinutes(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return 0;
  const [hStr, mStr] = timeStr.trim().split(':');
  const h = parseInt(hStr, 10) || 0;
  const m = parseInt(mStr, 10) || 0;
  return (h * 60 + m) % 1440;
}

/**
 * Formats "HH:mm" (24h) to "h:mm A" (12h) format.
 * E.g., "07:00" -> "7:00 AM", "00:00" -> "12:00 AM", "23:30" -> "11:30 PM".
 */
export function formatTimeTo12Hour(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return '12:00 AM';
  const [hStr, mStr] = timeStr.trim().split(':');
  let h = parseInt(hStr, 10) || 0;
  const m = parseInt(mStr, 10) || 0;
  const ampm = (h >= 12 && h < 24) ? 'PM' : 'AM';
  let displayH = h % 12;
  if (displayH === 0) displayH = 12;
  const displayM = m < 10 ? `0${m}` : `${m}`;
  return `${displayH}:${displayM} ${ampm}`;
}

/**
 * Calculates countdown duration from total minutes.
 */
function formatCountdown(totalSecRemaining) {
  if (totalSecRemaining <= 0) return 'Opening now';
  const hours = Math.floor(totalSecRemaining / 3600);
  const minutes = Math.floor((totalSecRemaining % 3600) / 60);
  const seconds = totalSecRemaining % 60;

  if (hours > 0) {
    return `Opens in ${hours}h ${minutes}m`;
  }
  if (minutes > 0) {
    return `Opens in ${minutes}m ${seconds}s`;
  }
  return `Opens in ${seconds}s`;
}

/**
 * Core Authoritative Global Platform Availability & Status Engine.
 * Evaluates master status, force modes, operating windows, and live countdowns strictly in IST.
 *
 * Precedence:
 * 1. forceStatus === 'FORCE_CLOSED' or mode === 'FORCE_CLOSED' -> CLOSED (FORCE_CLOSED)
 * 2. forceStatus === 'FORCE_OPEN' or mode === 'FORCE_OPEN'     -> OPEN (FORCE_OPEN)
 * 3. status === 'INACTIVE' or isActive === false               -> CLOSED (MANUALLY_INACTIVE)
 * 4. Normal Schedule Evaluation:
 *    - inside operating window  -> OPEN (ACTIVE)
 *    - outside operating window -> CLOSED (SCHEDULE_CLOSED)
 */
export function getPlatformAvailability(settings = {}, overrideDate = new Date()) {
  const merged = { ...DEFAULT_PLATFORM_SETTINGS, ...settings };
  const openingTime = merged.operatingHours?.start || merged.openingTime || '07:00';
  const closingTime = merged.operatingHours?.end || merged.closingTime || '00:00';
  const formattedOpeningTime = formatTimeTo12Hour(openingTime);
  const formattedClosingTime = formatTimeTo12Hour(closingTime);
  const operatingHoursText = `${formattedOpeningTime} – ${formattedClosingTime}`;

  const forceStatus = (merged.forceStatus || merged.mode || 'NONE').toUpperCase();
  const isMasterActive = merged.status ? (merged.status === 'ACTIVE') : (merged.isActive !== false);

  const istNow = getISTDate(overrideDate);
  const currMin = istNow.totalMinutes;
  const currSec = istNow.second;
  const currentTimeIST = `${formatTimeTo12Hour(istNow.timeString)}`;

  // Customer messages
  const customerTitle = merged.customer?.title?.trim() || merged.closedTitle?.trim() || "We're Currently Closed";
  const customerMessage = merged.customer?.message?.trim() || merged.closedMessage?.trim() || merged.noticeMessage?.trim() || '';
  const customerReopen = merged.customer?.reopeningMessage?.trim() || merged.reopeningMessage?.trim() || '';

  // Rider messages
  const riderTitle = merged.rider?.title?.trim() || 'Fleet Dispatch Paused';
  const riderMessage = merged.rider?.message?.trim() || merged.closedMessage?.trim() || 'The platform is currently offline for new order assignments and ride bookings.';
  const riderReopen = merged.rider?.reopeningMessage?.trim() || merged.reopeningMessage?.trim() || '';

  // Time calculations
  const openMin = parseTimeToMinutes(openingTime);
  const closeMin = (closingTime === '00:00' || closingTime === '24:00')
    ? 1440
    : parseTimeToMinutes(closingTime);

  // 1. Check Admin FORCE_CLOSED override
  if (forceStatus === 'FORCE_CLOSED') {
    return {
      isOpen: false,
      status: 'CLOSED',
      lifecycle: 'CLOSED',
      reason: 'FORCE_CLOSED',
      forceStatus: 'FORCE_CLOSED',
      mode: 'FORCE_CLOSED',
      statusText: '● NammaMayur is Temporarily Closed',
      subText: customerMessage || 'Platform is temporarily offline for maintenance.',
      badgeText: 'TEMPORARILY CLOSED',
      badgeColor: '#EF4444',
      closedTitle: customerTitle || 'NammaMayur is Temporarily Closed',
      closedMessage: customerMessage || 'We are currently unavailable. We will be back soon.',
      reopeningMessage: customerReopen || 'We will resume operations shortly.',
      countdownText: 'Temporarily closed by Admin',
      secondsUntilOpen: 0,
      windowProgressPct: 0,
      currentTimeIST,
      operatingHoursText,
      openingTime,
      closingTime,
      formattedOpeningTime,
      formattedClosingTime,
      customer: {
        title: customerTitle || 'NammaMayur is Temporarily Closed',
        message: customerMessage || 'We are currently unavailable. We will be back soon.',
        reopeningMessage: customerReopen || 'We will resume operations shortly.',
      },
      rider: {
        title: riderTitle || 'Fleet Dispatch Paused',
        message: riderMessage || 'Dispatch is temporarily offline by Admin instruction.',
        reopeningMessage: riderReopen || 'Fleet operations will resume shortly.',
      },
      canTransact: false,
    };
  }

  // 2. Check Admin FORCE_OPEN override
  if (forceStatus === 'FORCE_OPEN') {
    return {
      isOpen: true,
      status: 'OPEN',
      lifecycle: 'ACTIVE',
      reason: 'FORCE_OPEN',
      forceStatus: 'FORCE_OPEN',
      mode: 'FORCE_OPEN',
      statusText: '● NammaMayur is Open (Admin Override)',
      subText: `${formattedOpeningTime} – ${formattedClosingTime}`,
      badgeText: 'OPEN NOW (OVERRIDE)',
      badgeColor: '#10B981',
      closedTitle: customerTitle,
      closedMessage: customerMessage,
      reopeningMessage: customerReopen,
      countdownText: 'Open now (Continuous)',
      secondsUntilOpen: 0,
      windowProgressPct: 100,
      currentTimeIST,
      operatingHoursText,
      openingTime,
      closingTime,
      formattedOpeningTime,
      formattedClosingTime,
      customer: {
        title: customerTitle,
        message: customerMessage,
        reopeningMessage: customerReopen,
      },
      rider: {
        title: riderTitle,
        message: riderMessage,
        reopeningMessage: riderReopen,
      },
      canTransact: true,
    };
  }

  // 3. Check Master INACTIVE state
  if (!isMasterActive) {
    return {
      isOpen: false,
      status: 'CLOSED',
      lifecycle: 'CLOSED',
      reason: 'MANUALLY_INACTIVE',
      forceStatus: 'NONE',
      mode: 'NORMAL',
      statusText: '● NammaMayur is Offline',
      subText: customerMessage || 'Platform is temporarily offline. We will be back soon.',
      badgeText: 'PLATFORM INACTIVE',
      badgeColor: '#EF4444',
      closedTitle: customerTitle || 'NammaMayur is Temporarily Closed',
      closedMessage: customerMessage || 'We are currently unavailable. Please check back later.',
      reopeningMessage: customerReopen || 'New orders will resume soon.',
      countdownText: 'Temporarily offline',
      secondsUntilOpen: 0,
      windowProgressPct: 0,
      currentTimeIST,
      operatingHoursText,
      openingTime,
      closingTime,
      formattedOpeningTime,
      formattedClosingTime,
      customer: {
        title: customerTitle || 'NammaMayur is Temporarily Closed',
        message: customerMessage || 'We are currently unavailable. Please check back later.',
        reopeningMessage: customerReopen || 'New orders will resume soon.',
      },
      rider: {
        title: riderTitle || 'Fleet Dispatch Offline',
        message: riderMessage || 'Fleet dispatch is currently inactive.',
        reopeningMessage: riderReopen || 'Dispatches will resume soon.',
      },
      canTransact: false,
    };
  }

  // 4. Normal Schedule Evaluation in Asia/Kolkata (IST)
  let isScheduleOpen = false;
  let secondsUntilOpen = 0;
  let countdownText = '';
  let windowProgressPct = 0;

  if (openMin < closeMin) {
    // Daytime schedule (e.g. 07:00 -> 24:00 or 07:00 -> 23:00)
    isScheduleOpen = (currMin >= openMin && currMin < closeMin);

    if (isScheduleOpen) {
      const windowDuration = closeMin - openMin;
      const elapsed = currMin - openMin;
      windowProgressPct = Math.min(100, Math.max(0, Math.round((elapsed / windowDuration) * 100)));
      countdownText = `Open now until ${formattedClosingTime}`;
    } else if (currMin < openMin) {
      const minLeft = openMin - currMin;
      secondsUntilOpen = minLeft * 60 - currSec;
      countdownText = formatCountdown(secondsUntilOpen);
      windowProgressPct = 0;
    } else {
      // Past closing time: calculate till tomorrow opening
      const minLeft = (1440 - currMin) + openMin;
      secondsUntilOpen = minLeft * 60 - currSec;
      countdownText = `Opens tomorrow at ${formattedOpeningTime}`;
      windowProgressPct = 0;
    }
  } else if (openMin > closeMin) {
    // Overnight schedule crossing midnight (e.g. 22:00 -> 02:00)
    isScheduleOpen = (currMin >= openMin || currMin < closeMin);

    if (isScheduleOpen) {
      countdownText = `Open now until ${formattedClosingTime}`;
      windowProgressPct = 50;
    } else {
      const minLeft = openMin - currMin;
      secondsUntilOpen = minLeft * 60 - currSec;
      countdownText = formatCountdown(secondsUntilOpen);
      windowProgressPct = 0;
    }
  } else {
    // 24/7 Always Open
    isScheduleOpen = true;
    countdownText = 'Open 24/7';
    windowProgressPct = 100;
  }

  if (isScheduleOpen) {
    return {
      isOpen: true,
      status: 'OPEN',
      lifecycle: 'ACTIVE',
      reason: 'ACTIVE',
      forceStatus: 'NONE',
      mode: 'NORMAL',
      statusText: '● NammaMayur is Open',
      subText: `${formattedOpeningTime} – ${formattedClosingTime}`,
      badgeText: 'OPEN NOW',
      badgeColor: '#10B981',
      closedTitle: customerTitle,
      closedMessage: customerMessage,
      reopeningMessage: customerReopen || `Open today until ${formattedClosingTime}`,
      countdownText,
      secondsUntilOpen: 0,
      windowProgressPct,
      currentTimeIST,
      operatingHoursText,
      openingTime,
      closingTime,
      formattedOpeningTime,
      formattedClosingTime,
      customer: {
        title: customerTitle,
        message: customerMessage,
        reopeningMessage: customerReopen || `Open today until ${formattedClosingTime}`,
      },
      rider: {
        title: riderTitle,
        message: riderMessage,
        reopeningMessage: riderReopen || `Dispatch active until ${formattedClosingTime}`,
      },
      canTransact: true,
    };
  }

  // Outside Operating Schedule
  const defaultCustomerReopen = customerReopen || `New orders will open at ${formattedOpeningTime}.`;
  const defaultRiderReopen = riderReopen || `New dispatches will open at ${formattedOpeningTime}.`;

  return {
    isOpen: false,
    status: 'CLOSED',
    lifecycle: 'CLOSED',
    reason: 'SCHEDULE_CLOSED',
    forceStatus: 'NONE',
    mode: 'NORMAL',
    statusText: '● NammaMayur is Currently Closed',
    subText: customerMessage || `We are currently closed. Operating hours: ${operatingHoursText}`,
    badgeText: 'CURRENTLY CLOSED',
    badgeColor: '#F59E0B',
    closedTitle: customerTitle || "We're Currently Closed",
    closedMessage: customerMessage || 'We are currently unavailable. Please come back during our operating hours.',
    reopeningMessage: defaultCustomerReopen,
    countdownText,
    secondsUntilOpen,
    windowProgressPct,
    currentTimeIST,
    operatingHoursText,
    openingTime,
    closingTime,
    formattedOpeningTime,
    formattedClosingTime,
    customer: {
      title: customerTitle || "We're Currently Closed",
      message: customerMessage || 'We are currently unavailable. Please come back during our operating hours.',
      reopeningMessage: defaultCustomerReopen,
    },
    rider: {
      title: riderTitle || 'Fleet Dispatch Paused',
      message: riderMessage || 'The platform is currently offline for new order assignments and ride bookings.',
      reopeningMessage: defaultRiderReopen,
    },
    canTransact: false,
  };
}

/**
 * Boolean and helper methods
 */
export function isPlatformOpen(settings = {}, overrideDate = new Date()) {
  return getPlatformAvailability(settings, overrideDate).isOpen;
}

export function isPlatformCurrentlyOpen(settings = {}, overrideDate = new Date()) {
  return getPlatformAvailability(settings, overrideDate);
}

/**
 * Single Authoritative Firestore Realtime Listener for Global Platform Status.
 */
export function listenToGlobalPlatformStatus(callback) {
  const docRef = doc(db, 'platform_settings', 'global');
  return onSnapshot(docRef, (snapshot) => {
    if (snapshot.exists()) {
      const data = snapshot.data();
      const evalResult = getPlatformAvailability(data);
      callback({
        ...evalResult,
        statusLoading: false,
        isInitialized: true,
        lifecycle: evalResult.isOpen ? 'ACTIVE' : 'CLOSED',
        rawSettings: data,
      });
    } else {
      const evalResult = getPlatformAvailability(DEFAULT_PLATFORM_SETTINGS);
      callback({
        ...evalResult,
        statusLoading: false,
        isInitialized: true,
        lifecycle: evalResult.isOpen ? 'ACTIVE' : 'CLOSED',
        rawSettings: DEFAULT_PLATFORM_SETTINGS,
      });
    }
  }, (error) => {
    console.warn('[PlatformAvailabilityService] onSnapshot error:', error?.message);
    const evalResult = getPlatformAvailability(DEFAULT_PLATFORM_SETTINGS);
    callback({
      ...evalResult,
      statusLoading: false,
      isInitialized: true,
      lifecycle: evalResult.isOpen ? 'ACTIVE' : 'CLOSED',
      rawSettings: DEFAULT_PLATFORM_SETTINGS,
      error: error?.message,
    });
  });
}

/**
 * Fetch current Global Platform Status once from Firestore.
 */
export async function getGlobalPlatformStatus() {
  try {
    const docRef = doc(db, 'platform_settings', 'global');
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const data = snap.data();
      const evalResult = getPlatformAvailability(data);
      return {
        ...evalResult,
        statusLoading: false,
        isInitialized: true,
        lifecycle: evalResult.isOpen ? 'ACTIVE' : 'CLOSED',
        rawSettings: data,
      };
    }
  } catch (e) {
    console.warn('[PlatformAvailabilityService] getDoc error:', e?.message);
  }
  const evalResult = getPlatformAvailability(DEFAULT_PLATFORM_SETTINGS);
  return {
    ...evalResult,
    statusLoading: false,
    isInitialized: true,
    lifecycle: evalResult.isOpen ? 'ACTIVE' : 'CLOSED',
    rawSettings: DEFAULT_PLATFORM_SETTINGS,
  };
}

/**
 * Admin/Super Admin updater for Global Platform Status, Force Controls & Schedule.
 */
export async function updateGlobalPlatformStatus(updates, adminInfo = {}) {
  const docRef = doc(db, 'platform_settings', 'global');
  const payload = {
    ...updates,
    status: updates.status || (updates.isActive === false ? 'INACTIVE' : 'ACTIVE'),
    isActive: updates.isActive !== undefined ? updates.isActive : (updates.status !== 'INACTIVE'),
    forceStatus: updates.forceStatus || updates.mode || 'NONE',
    mode: updates.mode || updates.forceStatus || 'NORMAL',
    timezone: 'Asia/Kolkata',
    operatingHours: {
      start: updates.openingTime || updates.operatingHours?.start || '07:00',
      end: updates.closingTime || updates.operatingHours?.end || '00:00',
      timezone: 'Asia/Kolkata',
    },
    version: (updates.version || 1) + 1,
    updatedAt: serverTimestamp(),
    updatedBy: adminInfo?.email || adminInfo?.name || adminInfo?.uid || 'Admin',
    updatedById: adminInfo?.uid || 'admin_root',
  };
  await setDoc(docRef, payload, { merge: true });
  return { success: true, payload };
}
