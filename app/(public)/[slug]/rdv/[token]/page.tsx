import { t } from "@/lib/textes";

// TODO étape 3 : Mon rendez-vous
export default function Page() {
  return (
    <div className="flex flex-col gap-2 px-4 py-6">
      <h1 className="text-2xl font-bold">Mon rendez-vous</h1>
      <p className="text-attenue">{t.commun.bientot}</p>
    </div>
  );
}
