"use client";

import Link from "next/link";
import { useJapanToday } from "./JapanDateProvider";
import { formatJapaneseDate, isInEffect } from "@/lib/ruleChange";

/** トップページの簡潔な制度変更案内。 */
export default function PlasticSortingBanner({
  municipalityName,
  effectiveFrom,
  href,
  checkerHref,
}: {
  municipalityName: string;
  effectiveFrom: string;
  href: string;
  checkerHref: string;
}) {
  const started = isInEffect(effectiveFrom, useJapanToday());

  return (
    <p className="mt-3 rounded-lg border border-brand bg-[#f3f8ee] px-4 py-3 text-sm leading-relaxed text-gray-700">
      <span className="font-bold text-gray-900">{`${municipalityName}のお知らせ：`}</span>
      {formatJapaneseDate(effectiveFrom)}から「プラスチック」の分別収集が{started ? "始まりました" : "始まります"}。
      <Link href={href} className="ml-1 text-brand-strong underline underline-offset-2 hover:text-brand-strong-hover">
        変わる品目と出し方を見る
      </Link>
      <Link href={checkerHref} className="ml-3 text-brand-strong underline underline-offset-2 hover:text-brand-strong-hover">
        出せるか判定する
      </Link>
    </p>
  );
}
