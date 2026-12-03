import { suivreLienCourt } from "@/lib/lien-court";

/** GET /a/{code} : lien court des SMS vers /{slug}/avis/{token}. */
export async function GET(_: Request, { params }: { params: Promise<{ code: string }> }) {
  return suivreLienCourt((await params).code, "avis");
}
