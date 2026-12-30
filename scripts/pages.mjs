// Only ship the prerendered public shell and client assets. API routes run in Pages Functions.
import {
  cpSync,
  copyFileSync,
  mkdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { execFileSync } from "node:child_process";

rmSync("out", { recursive: true, force: true });
mkdirSync("out/_next", { recursive: true });
cpSync(".next/static", "out/_next/static", {
  recursive: true,
  filter: (path) => !path.endsWith(".map"),
});
copyFileSync(".next/server/app/index.html", "out/index.html");
copyFileSync("src/app/favicon.ico", "out/favicon.ico");
copyFileSync("public/og-result.png", "out/og-result.png");
copyFileSync("public/og-result.png", "out/opengraph-image.png");
writeFileSync("out/_redirects", "/opengraph-image /opengraph-image.png 200\n");
writeFileSync(
  "out/_routes.json",
  JSON.stringify({ version: 1, include: ["/api/*"], exclude: [] }),
);
writeFileSync(
  "out/_headers",
  "/*\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n",
);
if (process.platform === "darwin") {
  execFileSync("afconvert", [
    "-f",
    "m4af",
    "-d",
    "aac",
    "-b",
    "192000",
    "public/syougatu.wav",
    "out/syougatu.m4a",
  ]);
} else {
  execFileSync("ffmpeg", [
    "-i",
    "public/syougatu.wav",
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    "out/syougatu.m4a",
  ]);
}
