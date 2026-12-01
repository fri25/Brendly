"use client";

import { useEffect, useSyncExternalStore } from "react";
import { t } from "@/lib/textes";

/**
 * Enregistre le service worker (public/sw.js), en production seulement :
 * en développement, il masquerait les rechargements à chaud.
 */
export function EnregistrementServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      // Non bloquant : l'application fonctionne sans service worker.
    });
  }, []);
  return null;
}

function abonner(rappel: () => void) {
  window.addEventListener("online", rappel);
  window.addEventListener("offline", rappel);
  return () => {
    window.removeEventListener("online", rappel);
    window.removeEventListener("offline", rappel);
  };
}

/** Bandeau discret affiché tant que l'appareil n'a plus de réseau. */
export function BandeauHorsLigne() {
  const horsLigne = useSyncExternalStore(
    abonner,
    () => !navigator.onLine,
    () => false, // rendu serveur : en ligne par hypothèse
  );
  if (!horsLigne) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-0 bottom-0 z-50 bg-texte px-4 py-3 text-center text-sm font-medium text-fond"
      style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
    >
      {t.pwa.horsLigne}
    </div>
  );
}
