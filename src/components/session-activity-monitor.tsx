"use client";

import { useEffect, useRef } from "react";
import { SESSION_HEARTBEAT_INTERVAL_MS, SESSION_IDLE_TIMEOUT_MS } from "@/lib/session-timeout";

export function SessionActivityMonitor({ logoutAction }: { logoutAction: () => Promise<void> }) {
  const logoutForm = useRef<HTMLFormElement>(null);

  useEffect(() => {
    let lastActivityAt = Date.now();
    let lastHeartbeatAt = Date.now();
    let loggingOut = false;

    const logout = () => {
      if (loggingOut) return;
      loggingOut = true;
      logoutForm.current?.requestSubmit();
    };

    const markActivity = () => {
      const now = Date.now();
      if (now - lastActivityAt >= SESSION_IDLE_TIMEOUT_MS) {
        logout();
        return;
      }
      lastActivityAt = now;
    };

    const checkIdleAndRefresh = async () => {
      const now = Date.now();
      if (now - lastActivityAt >= SESSION_IDLE_TIMEOUT_MS) {
        logout();
        return;
      }
      if (now - lastHeartbeatAt < SESSION_HEARTBEAT_INTERVAL_MS) return;
      lastHeartbeatAt = now;
      try {
        const response = await fetch("/api/session/activity", { method: "POST", cache: "no-store", credentials: "same-origin" });
        if (response.redirected || response.status === 401) window.location.replace("/login?reason=idle");
      } catch {
        // Si la red está temporalmente desconectada, el siguiente intervalo lo reintentará.
      }
    };

    const activityEvents: Array<keyof WindowEventMap> = ["pointerdown", "keydown", "touchstart", "scroll"];
    activityEvents.forEach((event) => window.addEventListener(event, markActivity, { passive: true }));
    const timer = window.setInterval(checkIdleAndRefresh, 15_000);
    document.addEventListener("visibilitychange", checkIdleAndRefresh);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", checkIdleAndRefresh);
      activityEvents.forEach((event) => window.removeEventListener(event, markActivity));
    };
  }, []);

  return <form ref={logoutForm} action={logoutAction} className="hidden" aria-hidden="true"><button type="submit" tabIndex={-1}>Cerrar sesión</button></form>;
}
