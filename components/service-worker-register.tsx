"use client";

import { useEffect } from "react";

import { savePushSubscription } from "@/app/(app)/innstillinger/actions";
import { subscriptionKeys } from "@/lib/push-client";

/**
 * Registrerer service worker (public/sw.js) — kreves for push-varsler. Er varsler slått på,
 * sendes abonnementet til serveren på nytt, så de ikke står «på» uten at serveren vet om dem.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    async function register() {
      await navigator.serviceWorker.register("/sw.js");
      if (!("PushManager" in window)) return;
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      const keys = subscription && subscriptionKeys(subscription);
      if (keys) await savePushSubscription(keys);
    }
    if ("serviceWorker" in navigator) {
      register().catch(() => {
        // Ikke kritisk — appen fungerer uten, og vi prøver igjen neste gang appen åpnes
      });
    }
  }, []);
  return null;
}
