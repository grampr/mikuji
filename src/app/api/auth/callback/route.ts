import type { NextRequest } from "next/server";
import { cookieOptions, db, digest, nonce, origin, sid } from "@/lib/store";
import {
  callback,
  clientId,
  flow,
  issuer,
  redirect,
  resource,
} from "@/lib/nhport";

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const fail = () => redirect(origin + "/?login=error");
  const browser = req.cookies.get(flow)?.value;
  if (!browser || params.get("iss") !== issuer || !params.get("code"))
    return fail();
  const auth = db()
    .prepare(
      "DELETE FROM oauth WHERE state=? AND browser=? AND expires>? RETURNING verifier",
    )
    .get(params.get("state"), digest(browser), Date.now());
  if (!auth) return fail();
  const options = { redirect: "error", cache: "no-store" } as const;
  try {
    const token = await fetch(issuer + "/oauth/token", {
      ...options,
      signal: AbortSignal.timeout(10000),
      method: "POST",
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: clientId,
        code: params.get("code")!,
        redirect_uri: callback,
        code_verifier: String(auth.verifier),
        resource,
      }),
    });
    if (!token.ok) return fail();
    const { access_token } = await token.json();
    if (!access_token || typeof access_token !== "string") return fail();
    const profile = await fetch(resource, {
      ...options,
      signal: AbortSignal.timeout(10000),
      headers: { Authorization: "Bearer " + access_token },
    });
    if (!profile.ok) return fail();
    const user = await profile.json();
    if (
      user.client_id !== clientId ||
      typeof user.sub !== "string" ||
      !user.sub
    )
      return fail();
    const session = nonce();
    db()
      .prepare("DELETE FROM sessions WHERE id=?")
      .run(digest(req.cookies.get(sid)?.value || ""));
    db()
      .prepare("INSERT INTO sessions VALUES(?,?,?,?)")
      .run(
        digest(session),
        user.sub,
        user.name || "プレイヤー",
        Date.now() + 86400000,
      );
    const res = redirect(origin + "/");
    res.cookies.set(sid, session, { ...cookieOptions, maxAge: 86400 });
    return res;
  } catch {
    return fail();
  }
}
