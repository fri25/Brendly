import { Squelette } from "@/components/ui";

export default function Chargement() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 pb-6" aria-busy="true">
      <Squelette className="h-72 rounded-none sm:rounded-b-3xl" />
      <div className="flex flex-col gap-4 px-5">
        <Squelette className="h-16" />
        <Squelette className="h-64" />
      </div>
    </main>
  );
}
