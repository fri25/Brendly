"use client";

import { useEffect } from "react";

/**
 * Après une validation refusée, amène le focus sur le premier champ en erreur du formulaire
 * (lecteurs d'écran, clavier, et sur téléphone le champ fautif remonte à l'écran).
 * Un seul observateur pour toute l'application : les champs signalent leur erreur par
 * aria-invalid (components/ui.tsx), il suffit de guetter son apparition.
 */
export function FocusPremiereErreur() {
  useEffect(() => {
    let planifie = false;
    const formulaires = new Set<HTMLFormElement>();

    const traiter = () => {
      planifie = false;
      for (const form of formulaires) {
        const actif = document.activeElement;
        // Déjà sur un champ en erreur de ce formulaire (ex. le parcours de réservation le fait lui-même) : rien à faire.
        if (actif instanceof HTMLElement && form.contains(actif) && actif.getAttribute("aria-invalid") === "true") continue;
        const premier = form.querySelector<HTMLElement>('[aria-invalid="true"]');
        if (premier) {
          premier.focus();
          break;
        }
      }
      formulaires.clear();
    };

    const noter = (el: Element) => {
      const form = el.closest("form");
      if (form) formulaires.add(form);
    };

    const observateur = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === "attributes" && m.target instanceof Element && m.target.getAttribute("aria-invalid") === "true") {
          noter(m.target);
        }
        if (m.type === "childList") {
          for (const n of m.addedNodes) {
            if (!(n instanceof Element)) continue;
            if (n.getAttribute("aria-invalid") === "true") noter(n);
            else n.querySelectorAll('[aria-invalid="true"]').forEach(noter);
          }
        }
      }
      if (formulaires.size > 0 && !planifie) {
        planifie = true;
        requestAnimationFrame(traiter);
      }
    });
    observateur.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-invalid"] });
    return () => observateur.disconnect();
  }, []);

  return null;
}
