"use client";

import FormattedText from "./FormattedText";
import { useJapanToday } from "./JapanDateProvider";
import { formatJapaneseDate, getLastDayBefore, isInEffect } from "@/lib/ruleChange";
import type { PlasticSortingRule, RuleChange } from "@/lib/types";

const linkClass = "text-green-700 underline underline-offset-2 hover:text-green-800";

function PlasticSources({ rule }: { rule: PlasticSortingRule }) {
  return (
    <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
      <a href={rule.source_url} target="_blank" rel="noopener noreferrer" className={linkClass}>
        {rule.source_title}
        <span aria-hidden="true"> ↗</span>
      </a>
      <a href={rule.rulebook_url} target="_blank" rel="noopener noreferrer" className={linkClass}>
        {rule.rulebook_title}
        <span aria-hidden="true"> ↗</span>
      </a>
      <span className="text-xs leading-5 text-gray-500">確認日 {rule.source_checked_at}</span>
    </p>
  );
}

/** 品目ページの制度変更案内。新旧の適用期間を、施行日の前後どちらでも日付つきで示す。 */
export function RuleChangeNotice({ change, rule }: { change: RuleChange; rule?: PlasticSortingRule }) {
  const started = isInEffect(change.effective_from, useJapanToday());
  const startDate = formatJapaneseDate(change.effective_from);

  return (
    <section className="mt-4 rounded-md border border-sky-300 bg-sky-50 p-4 text-sm leading-relaxed text-gray-700">
      <h2 className="font-bold text-gray-900">
        {change.kind === "changed"
          ? `${startDate}から分別が${started ? "変わりました" : "変わります"}`
          : `${startDate}からプラスチックの分別収集が${started ? "始まりました" : "始まります"}`}
      </h2>
      {change.kind === "changed" && (
        <dl className="mt-2 space-y-1.5">
          <div>
            <dt className="text-xs text-gray-500">{formatJapaneseDate(getLastDayBefore(change.effective_from))}まで</dt>
            <dd>{change.before}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">{startDate}から</dt>
            <dd className="font-bold text-sky-800">{change.after}</dd>
          </div>
        </dl>
      )}
      {change.note && <p className="mt-2">{change.note}</p>}
      {rule && <PlasticSources rule={rule} />}
    </section>
  );
}

/** 「プラスチック」の共通の出し方。施行日前は開始日を見出しに明記し、現行ルールと誤解されないようにする。 */
export function PlasticSortingGuide({ rule, effectiveFrom }: { rule: PlasticSortingRule; effectiveFrom: string }) {
  const started = isInEffect(effectiveFrom, useJapanToday());

  return (
    <div>
      <h2 className="border-l-2 border-sky-500 pl-2 text-base font-bold text-gray-900">
        {started ? "「プラスチック」の出し方" : `「プラスチック」の出し方（${formatJapaneseDate(effectiveFrom)}から）`}
      </h2>
      <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-gray-700">
        {rule.steps.map((step, index) => (
          <li key={index}>{step}</li>
        ))}
      </ol>
      <FormattedText text={rule.notes} className="mt-2 whitespace-pre-line text-sm leading-relaxed text-gray-700" />
    </div>
  );
}
