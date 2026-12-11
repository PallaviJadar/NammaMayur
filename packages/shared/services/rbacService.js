/**
 * NammaMayur — Role-Based Access Control (RBAC) & Authorization Engine
 * Authoritative Multi-Tenant Governance (Project: your-firebase-project-id)
 *
 * Separation of Duties:
 * - SUPER_ADMIN: Master platform governance, pricing, serviceability, feature flags, emergency switches, admin account management, immutable audit inspection.
 * - ADMIN: Daily operational management (orders, driver dispatch, reassignments, merchant store operations, operational notifications).
 * - RIDER: Assigned delivery and taxi operations.
 * - CUSTOMER: Account, orders, rides, addresses, notifications.
 * - MERCHANT: Menu, catalog, store availability.
 *
 * CRITICAL ARCHITECTURE INVARIANT:
 * Authorization MUST be strictly derived from the authenticated Firebase UID and the authoritative
 * Firestore document `admins/{uid}` role field.
 * NEVER use email string matching, phone matching, or client-side heuristic overrides.
 */

const ROLES = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  ADMIN: 'ADMIN',
  RIDER: 'RIDER',
  DRIVER: 'DRIVER',
  CUSTOMER: 'CUSTOMER',
  MERCHANT: 'MERCHANT',
};

const PERMISSIONS = {
  // System & Platform Governance (Super Admin Exclusive)
  SYSTEM_SETTINGS: 'system.settings',
  SYSTEM_FEATURE_FLAGS: 'system.feature_flags',
  SYSTEM_SECURITY: 'system.security',
  SYSTEM_EMERGENCY: 'system.emergency',
  ADMINS_CREATE: 'admins.create',
  ADMINS_MANAGE: 'admins.manage',
  PRICING_MANAGE: 'pricing.manage',
  TAXI_FARE_MANAGE: 'taxi_fare.manage',
  SERVICEABILITY_MANAGE: 'serviceability.manage',
  AUDIT_VIEW_ALL: 'audit.view_all',
  PAYMENTS_MANAGE: 'payments.manage',
  OTP_RULES_MANAGE: 'otp_rules.manage',

  // Operational Management (Admin & Super Admin)
  ORDERS_VIEW: 'orders.view',
  ORDERS_MANAGE: 'orders.manage',
  ORDERS_ASSIGN: 'orders.assign',
  ORDERS_REASSIGN: 'orders.reassign',
  ORDERS_CANCEL: 'orders.cancel',
  ORDERS_CALCULATE_FULFILL: 'orders.calculate_fulfill',
  RIDERS_VIEW: 'riders.view',
  RIDERS_MANAGE: 'riders.manage',
  MERCHANTS_VIEW: 'merchants.view',
  MERCHANTS_MANAGE: 'merchants.manage',
  CUSTOMER_SUPPORT: 'customer.support',
  OPERATIONAL_NOTIFICATIONS: 'operational.notifications',
  FARE_ADJUST: 'fare.adjust',

  // Staff / Rider
  DELIVERIES_PERFORM: 'deliveries.perform',
  TAXI_PERFORM: 'taxi.perform',
  TELEMETRY_PUBLISH: 'telemetry.publish',

  // Customer
  ORDERS_CREATE: 'orders.create',
  RIDES_CREATE: 'rides.create',
  ADDRESSES_MANAGE: 'addresses.manage',
  NOTIFICATIONS_VIEW: 'notifications.view',
};

const ROLE_PERMISSIONS = {
  [ROLES.SUPER_ADMIN]: Object.values(PERMISSIONS),

  [ROLES.ADMIN]: [
    PERMISSIONS.ORDERS_VIEW,
    PERMISSIONS.ORDERS_MANAGE,
    PERMISSIONS.ORDERS_ASSIGN,
    PERMISSIONS.ORDERS_REASSIGN,
    PERMISSIONS.ORDERS_CANCEL,
    PERMISSIONS.ORDERS_CALCULATE_FULFILL,
    PERMISSIONS.RIDERS_VIEW,
    PERMISSIONS.RIDERS_MANAGE,
    PERMISSIONS.MERCHANTS_VIEW,
    PERMISSIONS.MERCHANTS_MANAGE,
    PERMISSIONS.CUSTOMER_SUPPORT,
    PERMISSIONS.OPERATIONAL_NOTIFICATIONS,
    PERMISSIONS.FARE_ADJUST,
    PERMISSIONS.NOTIFICATIONS_VIEW,
  ],

  [ROLES.RIDER]: [
    PERMISSIONS.DELIVERIES_PERFORM,
    PERMISSIONS.TAXI_PERFORM,
    PERMISSIONS.TELEMETRY_PUBLISH,
    PERMISSIONS.NOTIFICATIONS_VIEW,
  ],

  [ROLES.DRIVER]: [
    PERMISSIONS.DELIVERIES_PERFORM,
    PERMISSIONS.TAXI_PERFORM,
    PERMISSIONS.TELEMETRY_PUBLISH,
    PERMISSIONS.NOTIFICATIONS_VIEW,
  ],

  [ROLES.CUSTOMER]: [
    PERMISSIONS.ORDERS_CREATE,
    PERMISSIONS.RIDES_CREATE,
    PERMISSIONS.ADDRESSES_MANAGE,
    PERMISSIONS.NOTIFICATIONS_VIEW,
  ],

  [ROLES.MERCHANT]: [
    PERMISSIONS.MERCHANTS_VIEW,
    PERMISSIONS.NOTIFICATIONS_VIEW,
  ],
};

/**
 * Resolves effective user role strictly from authoritative role field.
 * Fail-closed:
 * - user missing -> ROLES.CUSTOMER
 * - role missing -> ROLES.CUSTOMER
 * - role = 'SUPER_ADMIN' -> ROLES.SUPER_ADMIN
 * - role = 'ADMIN' / 'OPERATION_ADMIN' / 'OPERATIONS' -> ROLES.ADMIN
 * - role = 'RIDER' / 'DRIVER' -> ROLES.RIDER / ROLES.DRIVER
 * - role = 'MERCHANT' -> ROLES.MERCHANT
 * - unknown role -> ROLES.CUSTOMER
 */
function resolveUserRole(user) {
  if (!user) return ROLES.CUSTOMER;

  const rawRole = typeof user === 'string' ? user : (user.role || '');
  const explicitRole = rawRole.toUpperCase().trim();

  if (explicitRole === ROLES.SUPER_ADMIN) {
    return ROLES.SUPER_ADMIN;
  }
  if (
    explicitRole === ROLES.ADMIN ||
    explicitRole === 'OPERATION_ADMIN' ||
    explicitRole === 'OPERATIONS' ||
    explicitRole === 'SUPPORT'
  ) {
    return ROLES.ADMIN;
  }
  if (explicitRole === ROLES.RIDER || explicitRole === ROLES.DRIVER) {
    return explicitRole;
  }
  if (explicitRole === ROLES.MERCHANT) {
    return ROLES.MERCHANT;
  }

  return ROLES.CUSTOMER;
}

/**
 * Checks whether a given role or user object has a specific permission.
 */
function hasPermission(roleOrUser, permission) {
  const role = typeof roleOrUser === 'string' ? resolveUserRole(roleOrUser) : resolveUserRole(roleOrUser);
  const granted = ROLE_PERMISSIONS[role] || [];
  return granted.includes(permission);
}

/**
 * Checks if user is authoritatively Super Admin.
 * Returns true ONLY if role === 'SUPER_ADMIN'.
 */
function isSuperAdmin(user) {
  return resolveUserRole(user) === ROLES.SUPER_ADMIN;
}

/**
 * Checks if user is an Admin (Normal Admin or Super Admin).
 */
function isAdmin(user) {
  const role = resolveUserRole(user);
  return role === ROLES.ADMIN || role === ROLES.SUPER_ADMIN;
}

/**
 * Validates permission and throws a controlled error if unauthorized.
 */
function assertPermission(user, permission, actionDescription = 'perform this action') {
  if (!hasPermission(user, permission)) {
    const role = resolveUserRole(user);
    const err = new Error(`Access Denied: Role '${role}' lacks permission '${permission}' to ${actionDescription}.`);
    err.code = 'PERMISSION_DENIED';
    err.requiredPermission = permission;
    err.userRole = role;
    throw err;
  }
}

module.exports = {
  ROLES,
  PERMISSIONS,
  ROLE_PERMISSIONS,
  resolveUserRole,
  hasPermission,
  isSuperAdmin,
  isAdmin,
  assertPermission,
};
