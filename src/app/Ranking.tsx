"use client";

import { BadgeCheck, Trophy, X } from "lucide-react";
import { useRef, useState } from "react";
import { FORTUNE_RANKS } from "./fortunes";
import { formatPlayed } from "./Proof";

type Row = {
  place: number;
  name: string;
  rank: string;
  score: string;
  mine: boolean;
  perfect: boolean;
  played: number | null;
};
type Board = {
  leaders: Row[];
  total: number;
  mine: Row | null;
  loggedIn: boolean;
  published: string | null;
};

export default function Ranking() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [period, setPeriod] = useState("all");
  const [board, setBoard] = useState<Board>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function load(next: string, publish?: boolean) {
    if (busy) return;
    setPeriod(next);
    setBusy(true);
    setError(false);
    try {
      if (publish !== undefined) {
        const update = await fetch("/api/ranking", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ publish }),
        });
        if (!update.ok) throw Error();
      }
      const res = await fetch("/api/ranking?period=" + next, {
        cache: "no-store",
      });
      if (!res.ok) throw Error();
      setBoard(await res.json());
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="relative z-10 mx-auto mt-5 flex items-center justify-center gap-2 border-b border-red-800/40 px-3 py-1.5 font-mincho text-sm font-bold tracking-wider text-red-900 hover:bg-red-800/5"
        onClick={() => {
          dialog.current?.showModal();
          load(period);
        }}
      >
        <Trophy size={16} aria-hidden />
        ランキング
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="ranking-heading"
        className="m-auto max-h-[88dvh] w-[min(92vw,28rem)] overflow-y-auto overscroll-contain rounded-sm border-4 border-double border-red-800 bg-[#fffcf5] px-4 py-6 text-center font-mincho text-gray-800 shadow-xl backdrop:bg-stone-950/45 sm:px-7"
      >
        <button
          aria-label="閉じる"
          className="absolute right-2 top-2 p-2 text-red-900"
          onClick={() => dialog.current?.close()}
        >
          <X size={20} />
        </button>
        <h2
          id="ranking-heading"
          className="font-brush text-3xl tracking-wider text-red-800"
        >
          精度ランキング
        </h2>
        <p className="mt-2 text-xs">
          一人一札・自己ベスト上位20人（全弾必中は全員）
        </p>
        <div className="my-4 flex justify-center">
          {[
            ["all", "通算"],
            ["today", "今日"],
          ].map(([key, label]) => (
            <button
              key={key}
              disabled={busy}
              aria-pressed={period === key}
              className="w-28 border border-red-800 py-1.5 text-sm text-red-800 aria-pressed:bg-red-800 aria-pressed:text-white"
              onClick={() => load(key)}
            >
              {label}
            </button>
          ))}
        </div>
        {busy ? (
          <p role="status">集計中…</p>
        ) : error || !board ? (
          <p role="alert">
            読み込めませんでした。
            <button className="underline" onClick={() => load(period)}>
              再試行
            </button>
          </p>
        ) : (
          <>
            {board.mine && (
              <p className="mb-3 bg-red-800/5 p-2 text-sm text-red-900">
                あなたは{" "}
                <b>
                  {board.total}人中 {board.mine.place}位
                </b>
                　{board.mine.rank}　{board.mine.score}%
              </p>
            )}
            {board.total === 0 ? (
              <p className="border-y border-red-900/20 py-6 text-sm">
                まだ記録がありません。
                <br />
                最初の一人になりませんか？
              </p>
            ) : (
              <table className="w-full table-fixed text-sm tabular-nums">
                <thead className="border-b border-red-800 text-xs text-red-900">
                  <tr>
                    <th className="w-12 py-2">順位</th>
                    <th className="text-left">参拝者</th>
                    <th className="w-14">運勢</th>
                    <th className="w-16 text-right">精度</th>
                  </tr>
                </thead>
                <tbody>
                  {board.leaders.map((row, i) => (
                    <tr
                      key={i}
                      className={
                        "border-b border-red-800/15 " +
                        (row.mine ? "bg-red-800/5 font-bold" : "")
                      }
                    >
                      <td
                        className={
                          "py-3 " +
                          (row.place <= 3 ? "font-bold text-red-800" : "")
                        }
                      >
                        {row.place}位
                      </td>
                      <td className="py-2 text-left">
                        <span className="block truncate" title={row.name}>
                          <bdi>{row.name}</bdi>
                          {row.mine && "（自分）"}
                        </span>
                        {row.perfect && row.played !== null && (
                          <span className="mt-0.5 block text-[11px] font-normal leading-snug">
                            <b className="flex items-center gap-0.5 text-[#8a6a17]">
                              <BadgeCheck size={13} aria-hidden />
                              全弾必中
                            </b>
                            <time dateTime={new Date(row.played).toISOString()}>
                              {formatPlayed(row.played)}
                            </time>
                          </span>
                        )}
                      </td>
                      <td>{row.rank}</td>
                      <td className="text-right">{row.score}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="mt-3 text-balance text-xs text-stone-600">
              同じ精度は同順位です。「全弾必中」の印は、四回とも100%とサーバーが判定した記録にだけ付き、最初に達成した日時を表示します。
              {period === "today" && "毎日午前0時（日本時間）に更新。"}
            </p>
            {board.loggedIn ? (
              <label className="mt-4 flex cursor-pointer items-center justify-center gap-2 text-xs">
                <input
                  className="accent-red-800"
                  type="checkbox"
                  checked={board.published !== null}
                  onChange={(e) => load(period, e.target.checked)}
                />
                nhportの表示名をランキングに公開する
              </label>
            ) : (
              <p className="mt-4 text-xs">
                ログインして遊ぶと匿名で参加できます。
              </p>
            )}
          </>
        )}
        <details className="mt-5 border-t border-dashed border-red-800/40 pt-3">
          <summary className="cursor-pointer text-sm font-bold text-red-800">
            運勢の順番と精度の目安
          </summary>
          <ol className="my-3 grid grid-cols-2 gap-x-5 text-sm">
            {FORTUNE_RANKS.map((item, i) => (
              <li
                key={item.rank}
                className="flex justify-between border-b border-red-800/10 py-1"
              >
                <span>
                  {i + 1}. {item.rank}
                </span>
                <span>{item.minScore}%〜</span>
              </li>
            ))}
          </ol>
          <p className="text-xs leading-relaxed">
            運勢の順番は
            <a
              className="underline"
              href="https://kegojinja.or.jp/taizen/omikujijunban/"
              target="_blank"
              rel="noreferrer"
            >
              警固神社の12種類の例
            </a>
            に沿っています。精度の基準はこのゲーム独自のものです。
          </p>
        </details>
      </dialog>
    </>
  );
}
