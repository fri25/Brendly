/**
 * « Ajouter à mon agenda » : fichier iCalendar (RFC 5545) et lien Google Agenda.
 */

export type Evenement = {
  uid: string;
  debut: Date | string;
  fin: Date | string;
  titre: string;
  lieu?: string | null;
  description?: string | null;
  url?: string | null;
};

/** 2030-01-14T08:00:00Z → 20300114T080000Z */
function dateIcs(d: Date | string): string {
  return new Date(d).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** Échappement des valeurs texte (virgule, point-virgule, antislash, retour à la ligne). */
function texteIcs(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Lignes de 75 octets au plus, continuées par un espace (RFC 5545 §3.1). */
function plier(ligne: string): string {
  const morceaux: string[] = [];
  let reste = ligne;
  while (new TextEncoder().encode(reste).length > 75) {
    let n = 75;
    while (new TextEncoder().encode(reste.slice(0, n)).length > 75) n--;
    morceaux.push(reste.slice(0, n));
    reste = ` ${reste.slice(n)}`;
  }
  morceaux.push(reste);
  return morceaux.join("\r\n");
}

export function genererIcs(e: Evenement, maintenant = new Date()): string {
  const lignes = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Brendly//Rendez-vous//FR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${e.uid}@brendly`,
    `DTSTAMP:${dateIcs(maintenant)}`,
    `DTSTART:${dateIcs(e.debut)}`,
    `DTEND:${dateIcs(e.fin)}`,
    `SUMMARY:${texteIcs(e.titre)}`,
    e.lieu ? `LOCATION:${texteIcs(e.lieu)}` : null,
    e.description ? `DESCRIPTION:${texteIcs(e.description)}` : null,
    e.url ? `URL:${e.url}` : null,
    "BEGIN:VALARM",
    "TRIGGER:-PT2H",
    "ACTION:DISPLAY",
    `DESCRIPTION:${texteIcs(e.titre)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].filter((l): l is string => l !== null);
  return lignes.map(plier).join("\r\n") + "\r\n";
}

export function lienGoogleAgenda(e: Evenement): string {
  const p = new URLSearchParams({
    action: "TEMPLATE",
    text: e.titre,
    dates: `${dateIcs(e.debut)}/${dateIcs(e.fin)}`,
  });
  if (e.lieu) p.set("location", e.lieu);
  if (e.description || e.url) p.set("details", [e.description, e.url].filter(Boolean).join("\n"));
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}
