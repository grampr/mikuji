"use client";

import { BadgeCheck, Copy, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

export type Proof = { code: string; played: number };

export const formatPlayed = (played: number) =>
  new Date(played).toLocaleString("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

/** 達成した本人にだけ見せる証明。ランキングには番号を出さない。 */
export function ProofCard({ proof }: { proof: Proof }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    const url = new URL(window.location.origin);
    url.searchParams.set("proof", proof.code);
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopied(true);
    } catch {
      window.prompt("以下をコピーしてください", url.toString());
    }
  };
  return (
    <section
      aria-label="全弾必中の証明"
      className="mt-3 border-4 border-double border-[#b8912f] bg-[#fffcf5] p-3 text-center font-mincho text-sm text-gray-800"
    >
      <h3 className="flex items-center justify-center gap-1.5 font-bold text-red-800">
        <BadgeCheck size={18} aria-hidden />
        全弾必中の証明
      </h3>
      <p className="mt-1 text-xs">
        {formatPlayed(proof.played)} 達成（四回とも100%）
      </p>
      <p className="mt-2 break-all font-mono text-xs">{proof.code}</p>
      <button
        type="button"
        onClick={copy}
        className="mx-auto mt-2 flex items-center gap-1.5 rounded border border-red-800 px-3 py-1.5 text-xs font-bold text-red-800 hover:bg-red-50"
      >
        <Copy size={14} aria-hidden />
        {copied ? "コピーしました" : "証明リンクをコピー"}
      </button>
      <p className="mt-2 text-xs leading-relaxed text-stone-600">
        このリンクが達成した本人の証になります。
        <br />
        人に見える場所には貼らないでください。
      </p>
    </section>
  );
}

/** 結果画面用。保存された証明をサーバーから読み込む。 */
export function MyProof() {
  const [proof, setProof] = useState<Proof | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/records", { cache: "no-store", signal: controller.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => setProof(data.proof ?? null))
      .catch(() => {});
    return () => controller.abort();
  }, []);
  return proof && <ProofCard proof={proof} />;
}

type Check =
  | { state: "loading" | "invalid" | "error" }
  | { state: "valid"; name: string; played: number };

/** 証明リンクを開いた人に、本物の記録かどうかを見せる。 */
export function ProofCheck({ code }: { code: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [check, setCheck] = useState<Check>({ state: "loading" });

  const load = useCallback(
    (signal?: AbortSignal) =>
      fetch("/api/proof?" + new URLSearchParams({ code }), {
        cache: "no-store",
        signal,
      })
        .then(async (res) => {
          if (res.status === 400) return setCheck({ state: "invalid" });
          if (!res.ok) throw Error();
          const { name, played } = await res.json();
          setCheck({ state: "valid", name, played });
        })
        .catch(() => {
          if (!signal?.aborted) setCheck({ state: "error" });
        }),
    [code],
  );

  useEffect(() => {
    const controller = new AbortController();
    dialog.current?.showModal();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="proof-heading"
      onClose={() => {
        const url = new URL(window.location.href);
        url.searchParams.delete("proof");
        window.history.replaceState({}, "", url.toString());
      }}
      className="m-auto w-[min(92vw,26rem)] rounded-sm border-4 border-double border-red-800 bg-[#fffcf5] px-5 py-7 text-center font-mincho text-gray-800 shadow-xl backdrop:bg-stone-950/45"
    >
      <button
        aria-label="閉じる"
        className="absolute right-2 top-2 p-2 text-red-900"
        onClick={() => dialog.current?.close()}
      >
        <X size={20} />
      </button>
      <h2
        id="proof-heading"
        className="font-brush text-3xl tracking-wider text-red-800"
      >
        全弾必中の証明
      </h2>
      <div aria-live="polite" className="mt-4">
        {check.state === "loading" && <p>照合中…</p>}
        {check.state === "error" && (
          <p>
            読み込めませんでした。
            <button
              className="underline"
              onClick={() => {
                setCheck({ state: "loading" });
                load();
              }}
            >
              再試行
            </button>
          </p>
        )}
        {check.state === "invalid" && (
          <p className="border-y border-stone-400 py-4 font-bold text-stone-700">
            この証明は確認できませんでした。
            <br />
            <span className="block text-balance text-xs font-normal">
              リンクが途中で切れているか、本物の記録ではありません。
            </span>
          </p>
        )}
        {check.state === "valid" && (
          <>
            <p className="flex items-center justify-center gap-1.5 font-bold text-red-800">
              <BadgeCheck size={20} aria-hidden />
              本物の記録です
            </p>
            <dl className="mt-4 divide-y divide-red-800/15 border-y border-red-800/30 text-sm">
              {[
                ["参拝者", check.name],
                ["達成日時", formatPlayed(check.played)],
                ["精度", "四回とも100%"],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 py-2">
                  <dt className="shrink-0 text-red-900">{label}</dt>
                  <dd className="min-w-0 break-words text-right font-bold">
                    <bdi>{value}</bdi>
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-balance text-xs leading-relaxed text-stone-600">
              参拝者の名前と達成日時は、通算ランキングの表示と同じです。
            </p>
          </>
        )}
      </div>
    </dialog>
  );
}
