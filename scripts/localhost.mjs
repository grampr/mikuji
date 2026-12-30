// nhport only accepts HTTPS redirects. Keep this listener on loopback.
import { createServer } from "node:https";
import { readFileSync } from "node:fs";

createServer(
  {
    key: readFileSync(".data/key.pem"),
    cert: readFileSync(".data/localhost.pem"),
  },
  (req, res) => {
    const url = new URL(req.url, "https://localhost:3443");
    if (
      req.headers.host !== "localhost:3443" ||
      req.method !== "GET" ||
      url.pathname !== "/api/auth/callback"
    ) {
      res.writeHead(404).end();
      return;
    }
    res
      .writeHead(303, {
        Location: "http://localhost:3000/api/auth/callback" + url.search,
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      })
      .end();
  },
).listen(3443, "127.0.0.1");
