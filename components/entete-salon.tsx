import Image from "next/image";
import Link from "next/link";
import { urlPhoto } from "@/lib/photos";

/** En-tête compact des pages secondaires d'un salon (réservation, rendez-vous, avis). */
export function EnTeteSalon({ nom, slug, logo }: { nom: string; slug: string; logo: string | null }) {
  const url = urlPhoto(logo);
  return (
    <Link href={`/${slug}`} className="flex items-center gap-3 self-start rounded-full pr-2 hover:opacity-80">
      {url ? (
        <Image src={url} alt="" width={40} height={40} sizes="40px" className="size-10 rounded-full object-cover" />
      ) : (
        <span aria-hidden className="flex size-10 items-center justify-center rounded-full bg-sable font-display text-lg text-accent">
          {nom.slice(0, 1).toUpperCase()}
        </span>
      )}
      <span className="font-display text-lg leading-tight">{nom}</span>
    </Link>
  );
}
