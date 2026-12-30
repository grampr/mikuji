"use client";

import { useEffect, useState } from "react";
import { ProofCard, type Proof } from "./Proof";

type Entry = {
  played: number;
  rank: string;
  score: string;
  seed: number;
  sig: string;
};
type Profile = {
  name: string | null;
  records: Entry[];
  proof?: Proof | null;
};

export default function Account({ failed }: { failed: boolean }) {
  const [profile, setProfile] = useState<Profile>();
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/records", { cache: "no-store", signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw Error();
        return res.json();
      })
      .then(setProfile)
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, []);
  return (
    <section className="mt-6 border-t border-red-800/25 pt-4 font-mincho text-sm">
      {failed && (
        <p role="alert" className="mb-2 text-red-800">
          ログインできませんでした。もう一度お試しください。
        </p>
      )}
      {error ? (
        <p role="alert">ログイン状態を確認できませんでした。</p>
      ) : !profile ? (
        <p>記録を確認中…</p>
      ) : !profile.name ? (
        <form action="/api/auth/login" method="post">
          <button className="rounded border border-red-800 px-4 py-2 font-bold text-red-800 hover:bg-red-50">
            nhportでログイン
          </button>
          <p className="mt-2 text-balance text-xs text-gray-600">
            ログインすると記録が残り、匿名でランキングに参加できます。
            <br />
            全弾必中（四回とも100%）の証明にもログインが必要です。
          </p>
        </form>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <span className="truncate">{profile.name} さん</span>
            <form action="/api/auth/logout" method="post">
              <button className="whitespace-nowrap text-xs underline">
                ログアウト
              </button>
            </form>
          </div>
          {profile.proof && <ProofCard proof={profile.proof} />}
          <details className="mt-3 text-left">
            <summary className="cursor-pointer text-center font-bold text-red-800">
              私の記録（直近20件）
            </summary>
            {profile.records.length === 0 && (
              <p className="mt-2 text-center text-xs">まだ記録はありません。</p>
            )}
            <ul className="mt-2 max-h-52 overflow-y-auto">
              {profile.records.map(({ played, rank, score, seed, sig }) => (
                <li key={played} className="border-t border-red-800/15">
                  <a
                    className="flex items-center justify-between gap-2 py-2 hover:bg-red-50"
                    href={
                      "/?" +
                      new URLSearchParams({
                        rank,
                        score,
                        seed: String(seed),
                        sig,
                      })
                    }
                  >
                    <time className="text-xs">
                      {new Date(played).toLocaleString("ja-JP", {
                        month: "numeric",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </time>
                    <b>{rank}</b>
                    <span>{score}% ›</span>
                  </a>
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </section>
  );
}
