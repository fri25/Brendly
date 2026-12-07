import { z } from "zod";
import { t } from "@/lib/textes";
import { HEURE_REGEX, enMinutes, premierChevauchement } from "@/lib/horaires";
import { PHOTOS_MAX_PAR_MODELE } from "@/lib/photos";
import { normaliserTelephone } from "@/lib/telephone";
import { CLES_COULEURS, type CleCouleur } from "@/lib/couleurs";

const v = t.validation;

// =============================================================================
// Étape 1 : comptes et salons
// =============================================================================

export const schemaInscription = z.object({
  nom: z.string().trim().min(2, v.nomCourt).max(100),
  email: z.string().trim().toLowerCase().pipe(z.email(v.emailInvalide)),
  motDePasse: z.string().min(8, v.motDePasseCourt).max(72),
  cgu: z.literal(true, { error: v.cguRequises }),
});

export const schemaConnexion = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email(v.emailInvalide)),
  motDePasse: z.string().min(1, v.motDePasseCourt),
});

/** Téléphone : chiffres, espaces, points, tirets, parenthèses, « + » initial ; 8 à 15 chiffres. */
const telephone = z
  .string()
  .trim()
  .regex(/^\+?[0-9 .()-]+$/, v.telephoneInvalide)
  .refine((s) => {
    const n = s.replace(/\D/g, "").length;
    return n >= 8 && n <= 15;
  }, v.telephoneInvalide)
  .transform((s) => (s.startsWith("+") ? "+" : "") + s.replace(/\D/g, ""));

export const schemaSalon = z.object({
  nom: z.string().trim().min(2, v.nomSalonCourt).max(100, v.nomSalonLong),
  ville: z.string().trim().min(1, v.villeRequise).max(100),
  telephone,
});

export type DonneesSalon = z.infer<typeof schemaSalon>;

// =============================================================================
// Étape 2 : configuration du salon
// =============================================================================

/** Texte facultatif : chaîne vide → null. */
const texteFacultatif = (max: number) =>
  z
    .string()
    .trim()
    .max(max, v.texteTropLong)
    .transform((s) => (s === "" ? null : s));

/** Nombre saisi en français : « 5 000 », « 5.000 », « 2500,50 », « 5 000 F CFA ». */
const nombreSaisi = z
  .string()
  .trim()
  .transform((s) => {
    const sansDevise = s.replace(/\s*(f\s*cfa|fcfa|cfa|f|xof)\s*$/i, "");
    const compact = sansDevise.replace(/\s/g, "");
    // « 5.000 » ou « 15.000.000 » : points des milliers (le franc CFA n'a pas de centimes).
    const sansPoints = /^\d{1,3}(\.\d{3})+$/.test(compact) ? compact.replaceAll(".", "") : compact;
    return sansPoints.replace(",", ".");
  });

const prixObligatoire = nombreSaisi
  .refine((s) => s !== "" && Number.isFinite(Number(s)), v.prixInvalide)
  .transform(Number)
  .pipe(z.number().min(0, v.prixInvalide).max(10_000_000, v.prixInvalide));

const prixFacultatif = nombreSaisi
  .refine((s) => s === "" || Number.isFinite(Number(s)), v.prixInvalide)
  .transform((s) => (s === "" ? null : Number(s)))
  .pipe(z.number().min(0, v.prixInvalide).max(10_000_000, v.prixInvalide).nullable());

const duree = z.coerce
  .number({ error: v.dureeInvalide })
  .int(v.dureeInvalide)
  .min(5, v.dureeInvalide)
  .max(720, v.dureeInvalide);

const dureeFacultative = z
  .string()
  .trim()
  .transform((s) => (s === "" ? null : Number(s)))
  .pipe(z.number({ error: v.dureeInvalide }).int(v.dureeInvalide).min(5, v.dureeInvalide).max(720, v.dureeInvalide).nullable());

const listeIds = z.array(z.uuid()).max(200);

export const schemaService = z.object({
  nom: z.string().trim().min(1, v.nomRequis).max(100, v.texteTropLong),
  categorie: texteFacultatif(50),
  description: texteFacultatif(1000),
  dureeMin: duree,
  prix: prixObligatoire,
  actif: z.boolean(),
  coiffeurs: listeIds,
});

export const schemaCoiffeur = z.object({
  nom: z.string().trim().min(1, v.nomRequis).max(100, v.texteTropLong),
  specialites: z
    .string()
    .max(500, v.texteTropLong)
    .transform((s) =>
      [...new Set(s.split(",").map((x) => x.trim()).filter(Boolean))].slice(0, 10),
    ),
  photo: z.string().trim().max(200).transform((s) => (s === "" ? null : s)),
  actif: z.boolean(),
  services: listeIds,
});

export const schemaModele = z.object({
  titre: z.string().trim().min(1, v.titreRequis).max(100, v.texteTropLong),
  description: texteFacultatif(1000),
  serviceId: z
    .string()
    .trim()
    .transform((s) => (s === "" ? null : s))
    .pipe(z.uuid().nullable()),
  prix: prixFacultatif,
  dureeMin: dureeFacultative,
  actif: z.boolean(),
  photos: z.array(z.string().max(200)).max(PHOTOS_MAX_PAR_MODELE, v.tropDePhotos),
});

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, v.dateInvalide);
const heure = z.string().regex(HEURE_REGEX, v.heureInvalide);

export const schemaPlage = z
  .object({
    jour: z.number().int().min(0).max(6),
    debut: heure,
    fin: heure,
  })
  .refine((p) => enMinutes(p.fin) > enMinutes(p.debut), v.plageInversee);

export const schemaPlages = z
  .array(schemaPlage)
  .max(70)
  .superRefine((plages, ctx) => {
    if (premierChevauchement(plages)) ctx.addIssue({ code: "custom", message: v.plagesChevauchent });
  });

export const schemaIndisponibilite = z
  .object({
    dateDebut: date,
    heureDebut: heure,
    dateFin: date,
    heureFin: heure,
    motif: texteFacultatif(200),
  })
  .refine((d) => `${d.dateFin}T${d.heureFin}` > `${d.dateDebut}T${d.heureDebut}`, {
    message: v.finAvantDebut,
    path: ["dateFin"],
  });

export const schemaFermeture = z
  .object({
    dateDebut: date,
    dateFin: date,
    motif: texteFacultatif(200),
  })
  .refine((d) => d.dateFin >= d.dateDebut, { message: v.finAvantDebut, path: ["dateFin"] });

// =============================================================================
// Étape 3 : réservation
// =============================================================================

const slugPublic = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(60);
const idFacultatif = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((s) => (s ? s : null))
  .pipe(z.uuid().nullable());

export const schemaDemandeCreneaux = z
  .object({
    slug: slugPublic,
    service: idFacultatif,
    modele: idFacultatif,
    coiffeur: idFacultatif,
    token: idFacultatif,
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    /** Avec `jours` : renvoie les jours qui ont au moins un créneau (à partir de `date`). */
    jours: z.coerce.number().int().min(1).max(31).optional(),
    /** Avec `jours` et `premier=1` : renvoie aussi le jour à afficher et ses créneaux (une seule requête). */
    premier: z.literal("1").optional(),
  })
  .refine((d) => d.service || d.modele || d.token, { message: "service, modele ou token requis" });

export const schemaDemandeReservation = z
  .object({
    slug: slugPublic,
    serviceId: idFacultatif,
    modeleId: idFacultatif,
    coiffeurId: idFacultatif,
    debut: z.iso.datetime({ offset: true }),
    nom: z.string().trim().min(2, v.nomCourt).max(100, v.texteTropLong),
    telephone: z
      .string()
      .max(30)
      .transform((s, ctx) => {
        const n = normaliserTelephone(s);
        if (!n) {
          ctx.addIssue({ code: "custom", message: v.telephoneInvalide });
          return z.NEVER;
        }
        return n;
      }),
    email: z
      .string()
      .trim()
      .max(200)
      .optional()
      .transform((s) => (s ? s.toLowerCase() : null))
      .pipe(z.email(v.emailInvalide).nullable()),
    consentementSms: z.boolean(),
  })
  .refine((d) => d.serviceId || d.modeleId, { message: "serviceId ou modeleId requis" });

/** Rendez-vous saisi par le salon (agenda). */
export const schemaRdvManuel = z.object({
  telephone: z.string().max(30).transform((s, ctx) => {
    const n = normaliserTelephone(s);
    if (!n) {
      ctx.addIssue({ code: "custom", message: v.telephoneInvalide });
      return z.NEVER;
    }
    return n;
  }),
  nom: z.string().trim().max(100, v.texteTropLong),
  serviceId: z.uuid(v.serviceInconnu),
  coiffeurId: z.uuid(v.coiffeurInconnu),
  date,
  heure,
});

export const schemaDeplacementManuel = z.object({
  coiffeurId: z.uuid(v.coiffeurInconnu),
  date,
  heure,
});

// =============================================================================
// Étape 4 : avis et notifications
// =============================================================================

export const schemaAvis = z.object({
  note: z.coerce.number({ error: t.avis.noteRequise }).int(t.avis.noteRequise).min(1, t.avis.noteRequise).max(5, t.avis.noteRequise),
  commentaire: texteFacultatif(1000),
});

export const DELAIS_RAPPEL_H = [2, 6, 12, 24, 48] as const;

export const schemaReglagesNotifications = z.object({
  delaiRappelH: z.coerce
    .number()
    .int()
    .refine((h) => (DELAIS_RAPPEL_H as readonly number[]).includes(h)),
  notifierSalonSms: z.boolean(),
});

// =============================================================================
// Étape 5 : abonnement
// =============================================================================

export const MOYENS_PAIEMENT = ["mtn_momo", "moov_money", "celtiis_cash", "especes", "virement", "autre"] as const;

export const schemaDeclarationPaiement = z.object({
  moyen: z.enum(MOYENS_PAIEMENT),
  reference: z.string().trim().min(3, v.referenceInvalide).max(100, v.texteTropLong),
  montant: prixObligatoire,
});

export const schemaPaiementAdmin = z.object({
  moyen: z.enum(MOYENS_PAIEMENT),
  reference: texteFacultatif(100),
  montant: prixObligatoire,
});

/** Moyens Mobile Money pour lesquels Brendly affiche un numéro de paiement. */
export const MOYENS_MOBILE_MONEY = ["mtn_momo", "moov_money", "celtiis_cash"] as const;
export type MoyenMobileMoney = (typeof MOYENS_MOBILE_MONEY)[number];
export type ComptePaiement = { moyen: MoyenMobileMoney; numero: string; beneficiaire: string; ussd: string | null };

/** Un compte Mobile Money saisi par le super-admin : tout vide = moyen non proposé. */
export const schemaComptePaiement = z
  .object({
    moyen: z.enum(MOYENS_MOBILE_MONEY),
    numero: z
      .string()
      .max(30)
      .transform((s, ctx) => {
        if (s.trim() === "") return null;
        const n = normaliserTelephone(s);
        if (!n) ctx.addIssue({ code: "custom", message: v.telephoneInvalide });
        return n;
      }),
    beneficiaire: texteFacultatif(100),
    ussd: texteFacultatif(60).refine((s) => s === null || /^[0-9*#]+$/.test(s), v.ussdInvalide),
  })
  .superRefine((c, ctx) => {
    if (c.numero && !c.beneficiaire) ctx.addIssue({ code: "custom", path: ["beneficiaire"], message: v.beneficiaireRequis });
    if (!c.numero && (c.beneficiaire || c.ussd)) ctx.addIssue({ code: "custom", path: ["numero"], message: v.telephoneInvalide });
  });

export const schemaParametres = z.object({
  prixMensuel: prixObligatoire,
  essaiJours: z.coerce.number().int().min(0).max(365),
  graceJours: z.coerce.number().int().min(0).max(60),
  instructionsPaiement: texteFacultatif(1000),
  comptes: z.array(schemaComptePaiement),
});

export const schemaJoursOfferts = z.coerce.number().int().min(1).max(365);

// =============================================================================
// Identité du salon (page « Mon salon »)
// =============================================================================

const telephoneInternational = z
  .string()
  .max(30)
  .transform((s, ctx) => {
    const n = normaliserTelephone(s);
    if (!n) {
      ctx.addIssue({ code: "custom", message: v.telephoneInvalide });
      return z.NEVER;
    }
    return n;
  });

export const schemaProfilSalon = z.object({
  nom: z.string().trim().min(2, v.nomSalonCourt).max(100, v.nomSalonLong),
  description: texteFacultatif(600),
  adresse: texteFacultatif(200),
  ville: z.string().trim().min(1, v.villeRequise).max(100),
  telephone: telephoneInternational,
  whatsapp: z
    .string()
    .trim()
    .transform((s) => (s === "" ? null : s))
    .pipe(telephoneInternational.nullable()),
  couleur: z.enum(CLES_COULEURS as [CleCouleur, ...CleCouleur[]]),
  logo: z.string().trim().max(200).transform((s) => (s === "" ? null : s)),
  couverture: z.string().trim().max(200).transform((s) => (s === "" ? null : s)),
  ordreCategories: z.array(z.string().trim().min(1).max(50)).max(30),
});

// =============================================================================
// Réglages de réservation (F5.5, F5.7, R2)
// =============================================================================

const entier = (min: number, max: number) =>
  z
    .string()
    .trim()
    // Un champ vide ne doit pas devenir 0.
    .regex(/^\d{1,4}$/, v.nombreEntre(min, max))
    .transform(Number)
    .pipe(z.number().min(min, v.nombreEntre(min, max)).max(max, v.nombreEntre(min, max)));

export const schemaReglagesReservation = z
  .object({
    confirmationAuto: z.boolean(),
    delaiMinH: entier(0, 168),
    delaiMaxJ: entier(1, 365),
    delaiAnnulationH: entier(0, 168),
  })
  // Sinon aucun créneau ne serait jamais proposé.
  .refine((d) => d.delaiMinH < d.delaiMaxJ * 24, { message: v.delaiMinTropLong, path: ["delaiMinH"] });

// =============================================================================
// Mot de passe oublié
// =============================================================================

export const schemaMotDePasseOublie = schemaConnexion.pick({ email: true });

export const schemaNouveauMotDePasse = z
  .object({
    jeton: z.string().min(1).max(200),
    motDePasse: schemaInscription.shape.motDePasse,
    confirmation: z.string(),
  })
  .refine((d) => d.motDePasse === d.confirmation, { message: v.motsDePasseDifferents, path: ["confirmation"] });

// =============================================================================
// Utilitaires
// =============================================================================

/** Regroupe les erreurs Zod par champ pour l'affichage dans les formulaires. */
export function erreursParChamp(erreur: z.ZodError): Record<string, string> {
  const res: Record<string, string> = {};
  for (const issue of erreur.issues) {
    const champ = String(issue.path[0] ?? "_");
    res[champ] ??= issue.message;
  }
  return res;
}

/** Lit un champ texte d'un FormData (absent → chaîne vide). */
export function texte(formData: FormData, nom: string): string {
  const val = formData.get(nom);
  return typeof val === "string" ? val : "";
}

/** Case à cocher : présente → true. */
export function caseCochee(formData: FormData, nom: string): boolean {
  return formData.get(nom) !== null;
}

/** Valeurs multiples (cases à cocher de même nom). */
export function liste(formData: FormData, nom: string): string[] {
  return formData.getAll(nom).filter((x): x is string => typeof x === "string");
}

/** Champ caché contenant du JSON ; JSON invalide → valeur par défaut. */
export function json<T>(formData: FormData, nom: string, defaut: T): T | unknown {
  try {
    return JSON.parse(texte(formData, nom) || "null") ?? defaut;
  } catch {
    return defaut;
  }
}
