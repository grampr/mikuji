import { json, verifySig } from "@/lib/store";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const ok =
    typeof body?.rank === "string" &&
    typeof body.score === "string" &&
    Number.isSafeInteger(body.seed) &&
    typeof body.sig === "string" &&
    verifySig(body.rank, body.score, String(body.seed), body.sig);
  return json({ ok }, ok ? 200 : 400);
}
