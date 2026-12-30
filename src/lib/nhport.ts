import { NextResponse } from "next/server";
import { cookieOptions, local, origin } from "./store";

export const issuer = "https://auth.nehaverse.net";
export const resource = issuer + "/oauth/userinfo";
export const clientId = "9QURoacms-6i2Iaw";
export const callback =
  (local ? "https://localhost:3443" : origin) + "/api/auth/callback";
export const flow = local ? "mikuji_flow" : "__Host-mikuji_flow";
export function redirect(url: string) {
  const res = NextResponse.redirect(url, 303);
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("Referrer-Policy", "no-referrer");
  res.cookies.set(flow, "", { ...cookieOptions, maxAge: 0 });
  return res;
}
