import * as functions from "firebase-functions";
import * as admin from "firebase-admin";

if (admin.apps.length === 0) {
  admin.initializeApp();
}

/**
 * Helper: Collect all valid native FCM tokens for an Admin/Rider
 */
async function getTokensForRole(collectionName: "admins" | "riders", docId?: string): Promise<string[]> {
  const tokens = new Set<string>();

  try {
    if (docId) {
      const docRef = admin.firestore().doc(`${collectionName}/${docId}`);
      const docSnap = await docRef.get();
      if (docSnap.exists) {
        const data = docSnap.data();
        if (data?.fcmToken && typeof data.fcmToken === "string" && !data.fcmToken.startsWith("fcm_dev_")) {
          tokens.add(data.fcmToken);
        }
        if (Array.isArray(data?.fcmTokens)) {
          data.fcmTokens.forEach((t: string) => {
            if (t && typeof t === "string" && !t.startsWith("fcm_dev_")) tokens.add(t);
          });
        }
      }

      // Check subcollection /devices
      const devSnap = await docRef.collection("devices").get();
      devSnap.forEach((devDoc) => {
        const d = devDoc.data();
        if (d?.token && typeof d.token === "string" && !d.token.startsWith("fcm_dev_")) {
          tokens.add(d.token);
        }
      });
    } else {
      // Fetch all docs in collection
      const snap = await admin.firestore().collection(collectionName).get();
      for (const d of snap.docs) {
        const data = d.data();
        if (data?.fcmToken && typeof data.fcmToken === "string" && !data.fcmToken.startsWith("fcm_dev_")) {
          tokens.add(data.fcmToken);
        }
        if (Array.isArray(data?.fcmTokens)) {
          data.fcmTokens.forEach((t: string) => {
            if (t && typeof t === "string" && !t.startsWith("fcm_dev_")) tokens.add(t);
          });
        }
        // Subcollections
        try {
          const devSnap = await d.ref.collection("devices").get();
          devSnap.forEach((devDoc) => {
            const devData = devDoc.data();
            if (devData?.token && typeof devData.token === "string" && !devData.token.startsWith("fcm_dev_")) {
              tokens.add(devData.token);
            }
          });
        } catch (ignored) {}
      }
    }
  } catch (err) {
    console.warn(`Error collecting tokens for ${collectionName}:`, err);
  }

  return Array.from(tokens);
}

/**
 * Admin Notification Trigger:
 * Fires when a new order is created in Firestore `orders/{orderId}`.
 * Sends a DATA-ONLY high-priority FCM payload to all registered Admin devices.
 */
export const onOrderCreated = functions
  .runWith({ timeoutSeconds: 60, memory: "256MB" })
  .firestore.document("orders/{orderId}")
  .onCreate(async (snap, context) => {
    const orderData = snap.data();
    if (!orderData) return;

    const orderId = String(context.params.orderId);
    console.log(`New order created: ${orderId}. Dispatching Admin FCM alert...`);

    try {
      const tokens = await getTokensForRole("admins");

      if (tokens.length === 0) {
        console.log("No registered Admin FCM tokens found.");
        return;
      }

      const title = "🚨 NEW ORDER RECEIVED!";
      const body = `Order #${orderId} - ${orderData.customerName || "Customer"} (₹${orderData.totalAmount || orderData.amount || 0})`;

      const sendPromises = tokens.map((token) => {
        const message: admin.messaging.Message = {
          token: token,
          data: {
            type: "NEW_ORDER",
            orderId: String(orderId),
            displayId: String(orderId),
            role: "ADMIN",
            title: String(title),
            body: String(body),
            customerName: String(orderData.customerName || "Customer"),
            totalAmount: String(orderData.totalAmount || orderData.amount || 0),
            serviceType: String(orderData.serviceType || "FOOD_ORDER"),
            deepLink: `/order-detail/${orderId}`,
          },
          android: {
            priority: "high",
            ttl: 0,
          },
          apns: {
            payload: {
              aps: {
                contentAvailable: true,
                sound: "ring.wav",
                badge: 1,
              },
            },
          },
        };
        return admin.messaging().send(message);
      });

      await Promise.all(sendPromises);
      console.log(`Successfully sent ${sendPromises.length} Admin FCM notifications for order ${orderId}`);
    } catch (error) {
      console.error(`Error dispatching Admin FCM notification for order ${orderId}:`, error);
    }
  });

/**
 * Rider Notification Trigger:
 * Fires when an order document in `orders/{orderId}` is updated and assigned to a rider.
 * Sends a DATA-ONLY high-priority FCM payload EXCLUSIVELY to the assigned rider.
 */
export const onOrderAssigned = functions
  .runWith({ timeoutSeconds: 60, memory: "256MB" })
  .firestore.document("orders/{orderId}")
  .onUpdate(async (change, context) => {
    const beforeData = change.before.data();
    const afterData = change.after.data();

    if (!afterData) return;

    const orderId = String(context.params.orderId);
    const newRiderId = afterData.riderId;

    if (!newRiderId || beforeData?.riderId === newRiderId) {
      return;
    }

    console.log(`Order ${orderId} assigned to Rider ${newRiderId}. Fetching rider FCM tokens...`);

    try {
      const tokens = await getTokensForRole("riders", newRiderId);

      if (tokens.length === 0) {
        console.log(`No valid FCM tokens found for Rider ${newRiderId}.`);
        return;
      }

      const title = "🛵 NEW DELIVERY ASSIGNED!";
      const body = `Order #${orderId} - Pickup: ${afterData.restaurantName || afterData.merchantName || "Store"} (₹${afterData.totalAmount || afterData.amount || 0})`;

      const sendPromises = tokens.map((token) => {
        const message: admin.messaging.Message = {
          token: token,
          android: {
            priority: "high",
            ttl: 0,
          },
          apns: {
            payload: {
              aps: {
                contentAvailable: true,
                sound: "ring.wav",
                badge: 1,
              },
            },
          },
          data: {
            type: "ORDER_ASSIGNED",
            orderId: String(orderId),
            displayId: String(orderId),
            role: "RIDER",
            title: String(title),
            body: String(body),
            customerName: String(afterData.customerName || "Customer"),
            totalAmount: String(afterData.totalAmount || afterData.amount || 0),
            serviceType: String(afterData.serviceType || "FOOD_ORDER"),
            deepLink: `/order-detail/${orderId}`,
          },
        };
        return admin.messaging().send(message);
      });

      await Promise.all(sendPromises);
      console.log(`Successfully sent ${sendPromises.length} FCM assignment alerts to Rider ${newRiderId}`);
    } catch (error) {
      console.error(`Error sending FCM notification to Rider ${newRiderId}:`, error);
    }
  });

/**
 * Taxi Ride Rider Notification Trigger:
 * Fires when a ride document in `taxiRides/{rideId}` is assigned to a driver.
 */
export const onTaxiRideAssigned = functions
  .runWith({ timeoutSeconds: 60, memory: "256MB" })
  .firestore.document("taxiRides/{rideId}")
  .onUpdate(async (change, context) => {
    const beforeData = change.before.data();
    const afterData = change.after.data();

    if (!afterData) return;

    const rideId = String(context.params.rideId);
    const newDriverId = afterData.driverId || afterData.riderId;

    if (!newDriverId || (beforeData?.driverId === newDriverId && beforeData?.riderId === newDriverId)) {
      return;
    }

    console.log(`Taxi ride ${rideId} assigned to Driver ${newDriverId}. Fetching tokens...`);

    try {
      const tokens = await getTokensForRole("riders", newDriverId);

      if (tokens.length === 0) {
        console.log(`No valid FCM tokens found for Driver ${newDriverId}.`);
        return;
      }

      const title = "🚖 NEW TAXI RIDE ASSIGNED!";
      const body = `Ride #${rideId} - Pickup: ${afterData.pickupAddress || "Location"} (₹${afterData.finalFare || afterData.estimatedFare || 0})`;

      const sendPromises = tokens.map((token) => {
        const message: admin.messaging.Message = {
          token: token,
          android: {
            priority: "high",
            ttl: 0,
          },
          apns: {
            payload: {
              aps: {
                contentAvailable: true,
                sound: "ring.wav",
                badge: 1,
              },
            },
          },
          data: {
            type: "RIDE_ASSIGNED",
            orderId: String(rideId),
            displayId: String(rideId),
            role: "RIDER",
            title: String(title),
            body: String(body),
            customerName: String(afterData.customerName || afterData.passengerName || "Passenger"),
            totalAmount: String(afterData.finalFare || afterData.estimatedFare || 0),
            serviceType: "TAXI_RIDES",
            deepLink: `/ride-tracking/${rideId}`,
          },
        };
        return admin.messaging().send(message);
      });

      await Promise.all(sendPromises);
      console.log(`Successfully sent ${sendPromises.length} FCM taxi ride alerts to Driver ${newDriverId}`);
    } catch (error) {
      console.error(`Error sending FCM taxi ride notification to Driver ${newDriverId}:`, error);
    }
  });
