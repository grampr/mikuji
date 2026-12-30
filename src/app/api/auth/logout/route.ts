import type { NextRequest } from "next/server";
import { cookieOptions, db, digest, json, origin, sid } from "@/lib/store";
import { redirect } from "@/lib/nhport";

export function POST(req: NextRequest) {
  if (req.headers.get("origin") !== origin) return json({}, 403);
  db()
    .prepare("DELETE FROM sessions WHERE id=?")
    .run(digest(req.cookies.get(sid)?.value || ""));
  const res = redirect(origin + "/");
  res.cookies.set(sid, "", { ...cookieOptions, maxAge: 0 });
  return res;
}
