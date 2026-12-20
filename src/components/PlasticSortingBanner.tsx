"use client";

import Link from "next/link";
import { useJapanToday } from "./JapanDateProvider";
import { formatJapaneseDate, isInEffect } from "@/lib/ruleChange";

/** トップページの簡潔な制度変更案内。 */
export default function PlasticSortingBanner({
  effectiveFrom,
  href,
  checkerHref,
}: {
  effectiveFrom: string;
  href: string;
  checkerHref: string;
}) {
  const started = isInEffect(effectiveFrom, useJapanToday());

  return (
    <p className="mt-4 rounded-md border border-sky-300 bg-sky-50 px-4 py-3 text-sm leading-relaxed text-gray-700">
      <span className="font-bold text-gray-900">福岡市のお知らせ：</span>
      {formatJapaneseDate(effectiveFrom)}から「プラスチック」の分別収集が{started ? "始まりました" : "始まります"}。
      <Link href={href} className="ml-1 text-green-700 underline underline-offset-2 hover:text-green-800">
        変わる品目と出し方を見る
      </Link>
      <Link href={checkerHref} className="ml-3 text-green-700 underline underline-offset-2 hover:text-green-800">
        出せるか判定する
      </Link>
    </p>
  );
}
