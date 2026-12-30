export function position(offset: number, round: number, elapsed: number) {
  const phase =
    (offset + Math.max(0, elapsed) * (2 + round * 1.2) * 0.12) % 200;
  return 100 - Math.abs(100 - phase);
}
