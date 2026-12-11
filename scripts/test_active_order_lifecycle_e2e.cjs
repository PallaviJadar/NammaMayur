/**
 * Active Order Lifecycle & Real-Time Terminal Status E2E Test Suite
 * NammaMayur Platform Engine
 * 
 * Verifies:
 * 1. isActiveOrder helper returns true for active states and false for terminal states.
 * 2. Case-insensitivity (DELIVERED, delivered, Delivered, COMPLETED, CANCELLED, REJECTED, FAILED).
 * 3. Exact screenshot regression case: Order #FD705848 with DELIVERED status produces null / hidden card.
 * 4. Multi-order filtering: selects the most recent active order among mixed delivered/cancelled orders.
 * 5. Multi-terminal orders: returns null when all orders are terminal.
 * 6. Real-time transition simulation: status update from OUT_FOR_DELIVERY to DELIVERED triggers card disappearance.
 * 7. Home screen & Orders screen data consistency.
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

// Terminal colors
const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const YELLOW = '\x1b[33m';
const CYAN = '\x1b[36m';
const RESET = '\x1b[0m';

let passedTests = 0;
let totalTests = 0;

function it(desc, fn) {
  totalTests++;
  try {
    fn();
    console.log(`  ${GREEN}✓ PASS:${RESET} ${desc}`);
    passedTests++;
  } catch (err) {
    console.error(`  ${RED}✗ FAIL:${RESET} ${desc}`);
    console.error(`    ${RED}${err.message}${RESET}`);
    if (err.stack) {
      console.error(`    ${err.stack.split('\n').slice(1, 4).join('\n')}`);
    }
  }
}

async function runTests() {
  console.log(`\n${CYAN}================================================================${RESET}`);
  console.log(`${CYAN}  ACTIVE ORDER LIFECYCLE & TERMINAL STATUS E2E TEST SUITE       ${RESET}`);
  console.log(`${CYAN}================================================================\n${RESET}`);

  const vm = require('vm');
  const orderServicePath = path.resolve(__dirname, '../packages/shared/services/orderService.js');
  let orderSrc = fs.readFileSync(orderServicePath, 'utf8');

  // Transform ESM export / import for VM execution
  orderSrc = orderSrc
    .replace(/import\s+[\s\S]*?from\s+['"][^'"]+['"];?/g, '// import removed')
    .replace(/export\s+const\s+/g, 'const ')
    .replace(/export\s+function\s+/g, 'function ')
    .replace(/export\s+async\s+function\s+/g, 'async function ')
    .replace(/export\s+default\s+/g, '// export default');

  const context = {
    console,
    Date,
    Math,
    String,
    Array,
    Set,
    Map,
    Promise,
    setTimeout,
    clearTimeout,
    db: null,
    doc: () => {},
    getDoc: () => {},
    setDoc: () => {},
    updateDoc: () => {},
    onSnapshot: () => {},
    collection: () => {},
    query: () => {},
    where: () => {},
  };

  vm.createContext(context);
  vm.runInContext(orderSrc + '\n;globalResult = { isActiveOrder, isTerminalOrder, isTerminalStatus, isOrderCancelled, ORDER_STATUS, TERMINAL_STATUSES };', context);

  const {
    isActiveOrder,
    isTerminalOrder,
    isTerminalStatus,
    isOrderCancelled,
    ORDER_STATUS,
    TERMINAL_STATUSES,
  } = context.globalResult;

  // -------------------------------------------------------------
  // Test Group 1: Canonical Status Definitions & Active Checks
  // -------------------------------------------------------------
  console.log(`${YELLOW}▶ Test Group 1: Canonical Status Helper Integrity${RESET}`);

  it('isActiveOrder is exported and defined as a function', () => {
    assert.strictEqual(typeof isActiveOrder, 'function');
  });

  it('isTerminalStatus accurately identifies all canonical terminal strings (case-insensitive)', () => {
    const terminalStrings = [
      'delivered', 'DELIVERED', 'Delivered',
      'completed', 'COMPLETED', 'Completed',
      'ride_completed', 'RIDE_COMPLETED',
      'cancelled', 'CANCELLED', 'Cancelled',
      'rejected', 'REJECTED', 'Rejected',
      'failed', 'FAILED', 'Failed',
      'payment_failed', 'customer_cancelled', 'admin_cancelled', 'rider_cancelled',
    ];
    for (const s of terminalStrings) {
      assert.strictEqual(isTerminalStatus(s), true, `Status "${s}" must be recognized as terminal`);
    }
  });

  it('isActiveOrder returns true for active lifecycle states', () => {
    const activeStates = [
      'placed', 'order_placed', 'order_created',
      'pending', 'pending_admin_review',
      'admin_accepted', 'confirmed', 'store_confirmed',
      'preparing', 'ready', 'ready_for_pickup',
      'rider_assigned', 'driver_assigned', 'rider_accepted', 'driver_accepted',
      'driver_arriving', 'driver_arrived', 'picked_up',
      'out_for_delivery', 'on_the_way', 'in_transit', 'ride_started',
    ];
    for (const st of activeStates) {
      const ord = { id: 'ord_123', status: st };
      assert.strictEqual(isActiveOrder(ord), true, `Order with status "${st}" must be active`);
      const ordUpper = { id: 'ord_123', status: st.toUpperCase() };
      assert.strictEqual(isActiveOrder(ordUpper), true, `Order with status "${st.toUpperCase()}" must be active`);
    }
  });

  // -------------------------------------------------------------
  // Test Group 2: Terminal States Protection (Delivered, Completed, Cancelled, etc.)
  // -------------------------------------------------------------
  console.log(`\n${YELLOW}▶ Test Group 2: Terminal States Disqualification${RESET}`);

  it('TEST 2: DELIVERED status (lowercase, uppercase, mixed) returns isActiveOrder === false', () => {
    assert.strictEqual(isActiveOrder({ id: 'ord_1', status: 'delivered' }), false);
    assert.strictEqual(isActiveOrder({ id: 'ord_2', status: 'DELIVERED' }), false);
    assert.strictEqual(isActiveOrder({ id: 'ord_3', status: 'Delivered' }), false);
    assert.strictEqual(isActiveOrder({ id: 'ord_4', orderStatus: 'DELIVERED' }), false);
  });

  it('TEST 3: COMPLETED / RIDE_COMPLETED status returns isActiveOrder === false', () => {
    assert.strictEqual(isActiveOrder({ id: 'ord_1', status: 'completed' }), false);
    assert.strictEqual(isActiveOrder({ id: 'ord_2', status: 'COMPLETED' }), false);
    assert.strictEqual(isActiveOrder({ id: 'ord_3', status: 'ride_completed' }), false);
    assert.strictEqual(isActiveOrder({ id: 'ord_4', status: 'RIDE_COMPLETED' }), false);
  });

  it('TEST 4: CANCELLED status (all actor variants) returns isActiveOrder === false', () => {
    assert.strictEqual(isActiveOrder({ id: 'ord_1', status: 'cancelled' }), false);
    assert.strictEqual(isActiveOrder({ id: 'ord_2', status: 'CANCELLED' }), false);
    assert.strictEqual(isActiveOrder({ id: 'ord_3', status: 'customer_cancelled' }), false);
    assert.strictEqual(isActiveOrder({ id: 'ord_4', status: 'admin_cancelled' }), false);
    assert.strictEqual(isActiveOrder({ id: 'ord_5', status: 'rider_cancelled' }), false);
  });

  it('TEST 4b: REJECTED and FAILED statuses return isActiveOrder === false', () => {
    assert.strictEqual(isActiveOrder({ id: 'ord_1', status: 'rejected' }), false);
    assert.strictEqual(isActiveOrder({ id: 'ord_2', status: 'REJECTED' }), false);
    assert.strictEqual(isActiveOrder({ id: 'ord_3', status: 'failed' }), false);
    assert.strictEqual(isActiveOrder({ id: 'ord_4', status: 'payment_failed' }), false);
  });

  it('Taxi Ride payment rejection returns isActiveOrder === false', () => {
    const taxiRide = {
      id: 'ride_123',
      serviceType: 'RIDE_BOOKING',
      pickupAddress: 'Mayur Complex',
      dropAddress: 'Bus Stand',
      paymentStatus: 'rejected',
      status: 'pending_admin_review',
    };
    assert.strictEqual(isActiveOrder(taxiRide), false);
  });

  // -------------------------------------------------------------
  // Test Group 3: The Exact Screenshot Regression Scenario
  // -------------------------------------------------------------
  console.log(`\n${YELLOW}▶ Test Group 3: Screenshot Case Regression Verification${RESET}`);

  it('THE SCREENSHOT CASE: Order #FD705848 with DELIVERED status produces isActiveOrder === false', () => {
    const screenshotOrder = {
      id: 'FD705848',
      orderId: 'FD705848',
      status: 'DELIVERED',
      deliveredAt: '2026-08-29T08:00:00.000Z',
      timeline: {
        placed: '2026-08-29T07:30:00.000Z',
        preparing: '2026-08-29T07:35:00.000Z',
        out_for_delivery: '2026-08-29T07:45:00.000Z',
        delivered: '2026-08-29T08:00:00.000Z',
      },
    };

    assert.strictEqual(isActiveOrder(screenshotOrder), false, 'Order #FD705848 MUST not be active');
    assert.strictEqual(isTerminalOrder(screenshotOrder), true, 'Order #FD705848 MUST be terminal');
  });

  // -------------------------------------------------------------
  // Test Group 4: Multiple Orders Selection Algorithm
  // -------------------------------------------------------------
  console.log(`\n${YELLOW}▶ Test Group 4: Multiple Orders Selection Logic${RESET}`);

  it('TEST 5: Mixed Orders (A=DELIVERED, B=OUT_FOR_DELIVERY, C=CANCELLED) selects Order B', () => {
    const orders = [
      { id: 'ord_A', orderId: '#ORD_A', status: 'DELIVERED', createdAt: '2026-08-29T10:00:00Z' },
      { id: 'ord_B', orderId: '#ORD_B', status: 'out_for_delivery', createdAt: '2026-08-29T09:30:00Z' },
      { id: 'ord_C', orderId: '#ORD_C', status: 'CANCELLED', createdAt: '2026-08-29T09:00:00Z' },
    ];

    const sorted = orders.slice().sort(
      (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
    );
    const active = sorted.find((o) => isActiveOrder(o));

    assert.ok(active, 'Must find an active order');
    assert.strictEqual(active.id, 'ord_B', 'Order B must be selected as the active order');
  });

  it('TEST 6: All Terminal Orders (A=DELIVERED, B=COMPLETED, C=CANCELLED) returns null (no card shown)', () => {
    const orders = [
      { id: 'ord_A', orderId: '#ORD_A', status: 'DELIVERED', createdAt: '2026-08-29T10:00:00Z' },
      { id: 'ord_B', orderId: '#ORD_B', status: 'COMPLETED', createdAt: '2026-08-29T09:30:00Z' },
      { id: 'ord_C', orderId: '#ORD_C', status: 'CANCELLED', createdAt: '2026-08-29T09:00:00Z' },
    ];

    const sorted = orders.slice().sort(
      (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
    );
    const active = sorted.find((o) => isActiveOrder(o));

    assert.strictEqual(active, undefined, 'No active order must be found');
  });

  // -------------------------------------------------------------
  // Test Group 5: Real-Time Transition Simulation
  // -------------------------------------------------------------
  console.log(`\n${YELLOW}▶ Test Group 5: Real-Time Lifecycle Transition Simulation${RESET}`);

  it('TEST 7: Real-time transition from OUT_FOR_DELIVERY to DELIVERED toggles active state', () => {
    let mockStateOrder = null;

    const simulateOrderSnapshot = (orderPayload) => {
      const isAct = isActiveOrder(orderPayload);
      mockStateOrder = isAct ? orderPayload : null;
    };

    // Step 1: Active order in flight
    const liveOrder = {
      id: 'ord_LIVE',
      orderId: '#FD705848',
      status: 'out_for_delivery',
      restaurantName: 'Mayur Kitchen',
      riderName: 'Ramesh',
    };
    simulateOrderSnapshot(liveOrder);

    assert.ok(mockStateOrder, 'Active order must be set during OUT_FOR_DELIVERY');
    assert.strictEqual(mockStateOrder.id, 'ord_LIVE');

    // Step 2: Rider delivers and marks DELIVERED
    const deliveredOrder = {
      ...liveOrder,
      status: 'DELIVERED',
      deliveredAt: new Date().toISOString(),
    };
    simulateOrderSnapshot(deliveredOrder);

    assert.strictEqual(mockStateOrder, null, 'Active order card state must become null immediately');
  });

  // -------------------------------------------------------------
  // Test Group 6: Consumer Files Source Code Audit
  // -------------------------------------------------------------
  console.log(`\n${YELLOW}▶ Test Group 6: Home & Orders Consumer Screens Audit${RESET}`);

  it('Home Screen (index.js) imports and enforces isActiveOrder on listener and card rendering', () => {
    const homeCode = fs.readFileSync(path.resolve(__dirname, '../apps/user-app/app/(tabs)/index.js'), 'utf8');
    assert.ok(homeCode.includes('isActiveOrder'), 'index.js must import isActiveOrder');
    assert.ok(homeCode.includes('sorted.find((o) => isActiveOrder(o))'), 'index.js must find active order using isActiveOrder');
    assert.ok(homeCode.includes('if (!order || !isActiveOrder(order)) return null'), 'ActiveOrderCard must guard against non-active orders');
    assert.ok(homeCode.includes('{activeOrder && isActiveOrder(activeOrder) ? <ActiveOrderCard order={activeOrder} /> : null}'), 'JSX must guard with isActiveOrder');
  });

  it('Orders Screen (orders.js) uses isActiveOrder for clean active vs past order separation', () => {
    const ordersCode = fs.readFileSync(path.resolve(__dirname, '../apps/user-app/app/(tabs)/orders.js'), 'utf8');
    assert.ok(ordersCode.includes('isActiveOrder'), 'orders.js must import isActiveOrder');
    assert.ok(ordersCode.includes('orders.filter(o => isActiveOrder(o))'), 'orders.js activeOrders must filter with isActiveOrder');
    assert.ok(ordersCode.includes('orders.filter(o => !isActiveOrder(o))'), 'orders.js pastOrders must filter with !isActiveOrder');
  });

  it('Order Tracking (order-tracking/index.js) uses isActiveOrder helper', () => {
    const trackingCode = fs.readFileSync(path.resolve(__dirname, '../apps/user-app/app/order-tracking/index.js'), 'utf8');
    assert.ok(trackingCode.includes('isActiveOrder'), 'order-tracking/index.js must import isActiveOrder');
    assert.ok(trackingCode.includes('sorted.find((o) => isActiveOrder(o))'), 'order-tracking/index.js must find active order using isActiveOrder');
  });

  // -------------------------------------------------------------
  // Summary
  // -------------------------------------------------------------
  console.log(`\n${CYAN}================================================================${RESET}`);
  console.log(`  TEST RESULTS: ${passedTests} / ${totalTests} PASSED (${Math.round((passedTests / totalTests) * 100)}%)`);
  console.log(`${CYAN}================================================================\n${RESET}`);

  if (passedTests === totalTests) {
    console.log(`${GREEN}✔ All Active Order Lifecycle & Terminal Status tests passed!${RESET}\n`);
    process.exit(0);
  } else {
    console.error(`${RED}✘ Some tests failed. Please review the errors above.${RESET}\n`);
    process.exit(1);
  }
}

runTests();
