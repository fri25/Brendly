import { suivreLienCourt } from "@/lib/lien-court";

/** GET /r/{code} : lien court des SMS vers /{slug}/rdv/{token}. */
export async function GET(_: Request, { params }: { params: Promise<{ code: string }> }) {
  return suivreLienCourt((await params).code, "rdv");
}
