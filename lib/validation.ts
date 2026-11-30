import { z } from "zod";
import { t } from "@/lib/textes";

const v = t.validation;

export const schemaInscription = z.object({
  nom: z.string().trim().min(1, v.nomRequis).max(100),
  email: z.string().trim().toLowerCase().pipe(z.email(v.emailInvalide)),
  motDePasse: z.string().min(8, v.motDePasseCourt).max(72),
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

/** Regroupe les erreurs Zod par champ pour l'affichage dans les formulaires. */
export function erreursParChamp(erreur: z.ZodError): Record<string, string> {
  const res: Record<string, string> = {};
  for (const issue of erreur.issues) {
    const champ = String(issue.path[0] ?? "_");
    res[champ] ??= issue.message;
  }
  return res;
}
