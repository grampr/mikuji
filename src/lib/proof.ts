import { createHmac, timingSafeEqual } from "node:crypto";

export type PerfectRecord = { id: number; sub: string; played: number };

// 1回でも外すとその回は96点以下になり、平均は最大99.0%。
// そのため、平均が100.0%の記録は4回すべて100点だったことを意味する。
export const PERFECT_SCORE = "100.0";

// 証明は1アカウントにつき1件。最初に達成した記録を使う。
export const ownPerfectQuery = `
    SELECT id, sub, played FROM records
    WHERE sub=? AND score='${PERFECT_SCORE}' ORDER BY played, id LIMIT 1
  `;

// 表示名はランキングと同じ規則にして、照合できるようにする。
export const perfectByIdQuery = `
    SELECT id, sub, played,
      COALESCE((SELECT name FROM ranking_names WHERE sub=r.sub),
        '参拝者 ' || printf('%03d',
          (SELECT MIN(id) FROM records WHERE sub=r.sub))) AS name
    FROM records r WHERE id=? AND score='${PERFECT_SCORE}'
  `;

export function proofCode(key: string, { id, sub, played }: PerfectRecord) {
  const mac = createHmac("sha256", key)
    .update(JSON.stringify(["perfect", id, sub, played]))
    .digest("hex");
  return id + "-" + mac.slice(0, 20);
}

/** 証明番号の形式が正しければ記録IDを返す */
export function proofId(code: string | null) {
  const match = /^([1-9]\d{0,14})-[a-f0-9]{20}$/.exec(code ?? "");
  return match ? Number(match[1]) : null;
}

export function verifyProof(key: string, record: PerfectRecord, code: string) {
  const expected = Buffer.from(proofCode(key, record));
  const actual = Buffer.from(code);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
