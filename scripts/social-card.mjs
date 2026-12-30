// Generate the Open Graph card on macOS using the system Mincho font.
import sharp from "sharp";

const blossom = (
  x,
  y,
  scale,
) => `<g transform="translate(${x} ${y}) scale(${scale})">
${[0, 72, 144, 216, 288].map((angle) => `<ellipse rx="20" ry="25" cy="-24" fill="#b73736" transform="rotate(${angle})"/>`).join("")}
<circle r="10" fill="#f4d58f"/></g>`;
const card = `<svg width="1529" height="768" xmlns="http://www.w3.org/2000/svg">
<rect width="1529" height="768" fill="#fffbf0"/>
<rect x="28" y="28" width="1473" height="712" stroke="#a72623" stroke-width="5" fill="none"/>
<rect x="41" y="41" width="1447" height="686" stroke="#c19b57" stroke-width="2" fill="none"/>
<circle cx="764" cy="380" r="306" fill="#f9ebda"/>
${blossom(167, 164, 1.4)}${blossom(297, 210, 0.6)}${blossom(224, 282, 0.86)}
${blossom(1362, 604, 1.4)}${blossom(1232, 558, 0.6)}${blossom(1305, 486, 0.86)}
<g text-anchor="middle" font-family="Hiragino Mincho Pro, serif" font-weight="bold">
<text x="764" y="193" font-size="48" fill="#9c2524" letter-spacing="10">令和九年</text>
<text x="764" y="383" font-size="165" fill="#261c18" letter-spacing="20">一撃必中</text>
<text x="764" y="515" font-size="86" fill="#261c18" letter-spacing="16">新春おみくじ</text>
<text x="764" y="633" font-size="68" fill="#9c2524" letter-spacing="12">2027</text>
</g></svg>`;
await sharp(Buffer.from(card)).png().toFile("public/og-result.png");
