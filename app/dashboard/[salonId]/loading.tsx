import { Squelette } from "@/components/ui";

export default function Chargement() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true">
      <Squelette className="h-10" />
      <Squelette className="h-24" />
      <Squelette className="h-24" />
    </div>
  );
}
