import { Squelette } from "@/components/ui";

export default function Chargement() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6" aria-busy="true">
      <Squelette className="h-28" />
      <Squelette className="h-48" />
      <Squelette className="h-48" />
    </main>
  );
}
