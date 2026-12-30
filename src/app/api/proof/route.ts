import type { NextRequest } from "next/server";
import {
  perfectByIdQuery,
  proofId,
  verifyProof,
  type PerfectRecord,
} from "@/lib/proof";
import { db, json, signingKey } from "@/lib/store";

export function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const id = proofId(code);
  const record =
    id === null
      ? undefined
      : (db().prepare(perfectByIdQuery).get(id) as
          (PerfectRecord & { name: string }) | undefined);
  if (!code || !record || !verifyProof(signingKey(), record, code))
    return json({ ok: false }, 400);
  return json({ ok: true, name: record.name, played: record.played });
}
