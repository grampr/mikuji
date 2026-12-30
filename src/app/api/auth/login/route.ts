import { cookieOptions, db, digest, nonce, origin, json } from "@/lib/store";
import {
  callback,
  clientId,
  flow,
  issuer,
  redirect,
  resource,
} from "@/lib/nhport";

export function POST(req: Request) {
  if (req.headers.get("origin") !== origin) return json({}, 403);
  const state = nonce(),
    verifier = nonce(),
    browser = nonce();
  db().prepare("DELETE FROM oauth WHERE expires<=?").run(Date.now());
  db()
    .prepare("INSERT INTO oauth VALUES(?,?,?,?)")
    .run(state, digest(browser), verifier, Date.now() + 600000);
  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: callback,
    scope: "profile",
    state,
    resource,
    code_challenge_method: "S256",
    code_challenge: digest(verifier),
  });
  const res = redirect(issuer + "/authorize?" + params);
  res.cookies.set(flow, browser, { ...cookieOptions, maxAge: 600 });
  return res;
}
