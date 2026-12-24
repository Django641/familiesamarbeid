"use client";

import { useEffect, useState } from "react";

import { removePushSubscription, savePushSubscription } from "@/app/(app)/innstillinger/actions";
import { subscriptionKeys, urlBase64ToUint8Array } from "@/lib/push-client";

/** Lagrer abonnementet på serveren. Trygt å gjenta — kaster hvis det ikke gikk. */
async function saveOnServer(subscription: PushSubscription) {
  const keys = subscriptionKeys(subscription);
  if (!keys) throw new Error("Ufullstendig abonnement");
  const res = await savePushSubscription(keys);
  if (res.error) throw new Error(res.error);
}

export type PushState =
  | "loading" // sjekker støtte/eksisterende abonnement
  | "unsupported" // nettleseren støtter ikke push
  | "ios_needs_install" // iOS: må legges på Hjem-skjerm først
  | "denied" // bruker har blokkert varsler
  | "off"
  | "on"
  | "working"; // holder på å skru av/på

/** Push-varsler på denne enheten: status, og av/på. */
export function usePush() {
  const [state, setState] = useState<PushState>("loading");
  const [error, setError] = useState<string | null>(null);
  const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

  useEffect(() => {
    async function check() {
      if (!vapidKey) {
        setState("unsupported");
        return;
      }
      const supported =
        "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      if (!supported) {
        // iOS Safari uten hjemskjerm-installasjon mangler PushManager
        const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
        const standalone = window.matchMedia("(display-mode: standalone)").matches;
        setState(isIos && !standalone ? "ios_needs_install" : "unsupported");
        return;
      }
      if (Notification.permission === "denied") {
        setState("denied");
        return;
      }
      let subscription: PushSubscription | null = null;
      try {
        const registration = await navigator.serviceWorker.ready;
        subscription = await registration.pushManager.getSubscription();
        // «På» betyr at serveren også har abonnementet, ikke bare telefonen.
        if (subscription) await saveOnServer(subscription);
        setState(subscription ? "on" : "off");
      } catch {
        if (subscription) setError("Fikk ikke bekreftet at varsler virker. Sjekk nettet og aktiver på nytt.");
        setState("off");
      }
    }
    check();
  }, [vapidKey]);

  async function enable() {
    if (!vapidKey) return;
    setState("working");
    setError(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      });
      await saveOnServer(subscription);
      setState("on");
    } catch {
      setError("Klarte ikke å aktivere varsler. Prøv igjen.");
      setState("off");
    }
  }

  async function disable() {
    setState("working");
    setError(null);
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await removePushSubscription(subscription.endpoint);
        await subscription.unsubscribe();
      }
      setState("off");
    } catch {
      setError("Klarte ikke å skru av. Prøv igjen.");
      setState("on");
    }
  }

  return { state, error, enable, disable };
}
