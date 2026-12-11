/**
 * packages/shared/services/platformStatusService.js
 *
 * Core Authoritative Platform Status & Availability Engine for NammaMayur.
 * Re-exports and integrates with platformAvailabilityService.
 */

export * from './platformAvailabilityService';

import {
  DEFAULT_PLATFORM_SETTINGS,
  getISTDate,
  parseTimeToMinutes,
  formatTimeTo12Hour,
  getPlatformAvailability,
  isPlatformOpen,
  isPlatformCurrentlyOpen,
  listenToGlobalPlatformStatus,
  getGlobalPlatformStatus,
  updateGlobalPlatformStatus,
} from './platformAvailabilityService';

export {
  DEFAULT_PLATFORM_SETTINGS,
  getISTDate,
  parseTimeToMinutes,
  formatTimeTo12Hour,
  getPlatformAvailability,
  isPlatformOpen,
  isPlatformCurrentlyOpen,
  listenToGlobalPlatformStatus,
  getGlobalPlatformStatus,
  updateGlobalPlatformStatus,
};
