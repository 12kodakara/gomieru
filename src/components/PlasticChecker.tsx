"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import FormattedText from "./FormattedText";
import ItemLinkGrid from "./ItemLinkGrid";
import { useJapanToday } from "./JapanDateProvider";
import SearchBox from "./SearchBox";
import type { ItemLink } from "@/lib/itemViews";
import { walkChecker } from "@/lib/plasticChecker";
import { formatJapaneseDate, getLastDayBefore, isInEffect } from "@/lib/ruleChange";
import type { Municipality, PlasticSortingRule } from "@/lib/types";

const linkClass = "text-green-700 underline underline-offset-2 hover:text-green-800";
const buttonClass =
  "min-h-11 rounded-md border px-4 py-2 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700";

const verdictClasses = {
  plastic: "border-sky-400 bg-sky-50",
  excluded: "border-gray-300 bg-gray-50",
  other: "border-gray-300 bg-gray-50",
  unknown: "border-amber-400 bg-amber-50",
} as const;

const subscribeNothing = () => () => {};

/** サーバー描画のHTML(JavaScript初期化前)ではfalse、初期化後はtrue。 */
function useIsInteractive(): boolean {
  return useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  );
}

interface PlasticCheckerProps {
  rule: PlasticSortingRule;
  municipality: Pick<Municipality, "name">;
  effectiveFrom: string;
  /** 判定結果に出す品目へのリンク(品目ID → リンク。サーバー側で公開品目だけを用意する) */
  itemLinks: Record<string, ItemLink>;
}

/**
 * 「プラスチック」に出せるかを、公式の対象条件に沿って1問ずつ確認する。
 * 回答の変更・やり直しができ、判断できない場合は分別を確定せず品目検索や問い合わせ先へ案内する。
 */
export default function PlasticChecker({ rule, municipality, effectiveFrom, itemLinks }: PlasticCheckerProps) {
  const today = useJapanToday();
  const interactive = useIsInteractive();
  const [answers, setAnswers] = useState<number[]>([]);
  const focusRef = useRef<HTMLHeadingElement & HTMLLegendElement>(null);
  const answeredOnce = useRef(false);
  const checker = rule.checker;

  // 回答のたびに次の質問(または判定結果)へフォーカスを移し、キーボード・読み上げで続けて操作できるようにする。
  useEffect(() => {
    if (answeredOnce.current) focusRef.current?.focus();
  }, [answers]);

  if (!checker) return null;

  const started = isInEffect(effectiveFrom, today);
  const { steps, current, result } = walkChecker(checker, answers);
  const answer = (next: number[]) => {
    answeredOnce.current = true;
    setAnswers(next);
  };
  const resultItems = (result?.item_ids ?? []).flatMap((id) => (itemLinks[id] ? [itemLinks[id]] : []));

  return (
    <section id="plastic-checker" aria-labelledby="plastic-checker-title" className="scroll-mt-16">
      <h2 id="plastic-checker-title" className="border-l-2 border-sky-500 pl-2 text-base font-bold text-gray-900">
        「プラスチック」に出せるか判定する
      </h2>
      {!started && (
        <p className="mt-2 text-sm leading-relaxed text-gray-700">
          {formatJapaneseDate(effectiveFrom)}から始まる分別の判定です。
          {formatJapaneseDate(getLastDayBefore(effectiveFrom))}までは、これまでどおりの分別で出してください。
        </p>
      )}

      {steps.length > 0 && (
        <ol className="mt-3 space-y-1.5 text-sm">
          {steps.map((step, index) => (
            <li key={step.question.id} className="flex items-start justify-between gap-3 border-b border-gray-200 pb-1.5">
              <span className="text-gray-700">
                {step.question.text}
                <span className="ml-1 font-bold text-gray-900">→ {step.question.options[step.optionIndex].label}</span>
              </span>
              <button
                type="button"
                onClick={() => answer(answers.slice(0, index))}
                className={`shrink-0 text-sm ${linkClass}`}
                aria-label={`「${step.question.text}」の回答を変更する`}
              >
                変更
              </button>
            </li>
          ))}
        </ol>
      )}

      {current && (
        <fieldset className="mt-3 rounded-md border border-gray-300 p-4">
          <legend ref={focusRef} tabIndex={-1} className="px-1 text-sm font-bold text-gray-900 outline-none">
            質問{steps.length + 1}　{current.text}
          </legend>
          {current.hint && <p className="text-xs leading-relaxed text-gray-500">{current.hint}</p>}
          {!interactive && (
            <p role="status" className="mt-2 text-xs font-bold text-gray-600">
              読み込み中です。ボタンが押せるようになるまでお待ちください。
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {current.options.map((option, index) => (
              <button
                key={option.label}
                type="button"
                disabled={!interactive}
                onClick={() => answer([...answers, index])}
                className={`${buttonClass} border-gray-300 bg-white text-gray-900 hover:border-green-700 hover:text-green-800 disabled:cursor-wait disabled:border-gray-200 disabled:text-gray-400`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {result && (
        <div className={`mt-3 rounded-md border-2 p-4 text-sm leading-relaxed text-gray-700 ${verdictClasses[result.verdict]}`}>
          <p className="text-xs font-semibold text-gray-500">判定結果</p>
          <h3 ref={focusRef} tabIndex={-1} className="mt-0.5 text-base font-bold text-gray-900 outline-none">
            {result.title}
          </h3>
          {result.verdict === "plastic" && !started && (
            <p className="mt-2 font-bold text-sky-800">
              {formatJapaneseDate(effectiveFrom)}からの分別です。それまでは、これまでどおりの分別で出してください。
            </p>
          )}
          {result.body.map((text) => (
            <FormattedText key={text} text={text} className="mt-2" />
          ))}
          {result.verdict === "plastic" && (
            <ol className="mt-2 list-decimal space-y-1.5 pl-5">
              {rule.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          )}
          {resultItems.length > 0 && (
            <div className="mt-3">
              <p className="text-xs font-semibold text-gray-500">関連する品目</p>
              <div className="mt-1">
                <ItemLinkGrid items={resultItems} trackRelated />
              </div>
            </div>
          )}
          {result.verdict !== "plastic" && (
            <div className="mt-3">
              <SearchBox placeholder={`${municipality.name}のごみ品目を検索`} />
            </div>
          )}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        {steps.length > 0 && (
          <button
            type="button"
            onClick={() => answer([])}
            className={`${buttonClass} border-gray-300 bg-white text-gray-700 hover:border-green-700`}
          >
            最初からやり直す
          </button>
        )}
        <a href={checker.source_url} target="_blank" rel="noopener noreferrer" className={linkClass}>
          {checker.source_title}
          <span aria-hidden="true"> ↗</span>
        </a>
      </div>
    </section>
  );
}
