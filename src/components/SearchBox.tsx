"use client";

import { useRouter } from "next/navigation";
import { useJapanToday } from "./JapanDateProvider";
import { useCurrentSearchTarget, useDefaultSearchTarget, type SearchIndexTarget } from "./SearchIndexProvider";
import { analytics } from "@/lib/analytics";
import { isSearchPath, removePersonalInfo } from "@/lib/privacy";
import { useId, useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
import { suggestFromIndex, type IndexSearchResult } from "@/lib/searchCore";
import { useSearchIndex } from "@/lib/searchIndexClient";

interface SearchBoxProps {
  placeholder?: string;
  defaultValue?: string;
  /** 検索する自治体。未指定なら表示中のページの自治体(PageShell)、それもなければ既定の地域(layout.tsx) */
  target?: SearchIndexTarget;
}

const MAX_SUGGESTIONS = 8;

/** 検索結果ページのURL。既定の地域なら自治体を付けない(既存のURLのまま) */
export function buildSearchUrl(query: string, municipalityId: string | undefined, defaultMunicipalityId: string | undefined): string {
  const m = municipalityId && municipalityId !== defaultMunicipalityId ? `&m=${encodeURIComponent(municipalityId)}` : "";
  return `/search/?q=${encodeURIComponent(query)}${m}`;
}

export default function SearchBox({ placeholder, defaultValue, target: targetProp }: SearchBoxProps) {
  const [value, setValue] = useState(defaultValue ?? "");
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  // 検索候補の索引は、検索欄を使い始めたときに初めて読み込む(ページを開いただけでは取得しない)
  const [wantsSuggestions, setWantsSuggestions] = useState(false);
  const listboxId = useId();
  const router = useRouter();
  const today = useJapanToday();
  const defaultTarget = useDefaultSearchTarget();
  const currentTarget = useCurrentSearchTarget();
  const target = targetProp ?? currentTarget ?? defaultTarget;
  const isOtherMunicipality = target !== undefined && target.municipalityId !== defaultTarget?.municipalityId;
  const indexState = useSearchIndex(wantsSuggestions ? target?.municipalityId : undefined, target?.version);

  const suggestions: IndexSearchResult[] = useMemo(
    () => (indexState.status === "ready" ? suggestFromIndex(indexState.index, value, today, MAX_SUGGESTIONS) : []),
    [indexState, value, today],
  );

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (activeIndex >= 0 && suggestions[activeIndex]) {
      handleSelect(suggestions[activeIndex]);
      return;
    }
    const input = value.trim();
    if (!input) return;
    setIsOpen(false);
    // 個人情報とみられる文字はURLに入れない。移動はページの全読み込みにする(検索ページでは広告コードを読み込まない)
    window.location.assign(buildSearchUrl(removePersonalInfo(input), target?.municipalityId, defaultTarget?.municipalityId));
  }

  function handleSelect(suggestion: IndexSearchResult) {
    setIsOpen(false);
    setActiveIndex(-1);
    analytics.trackSelect("suggestion", suggestion.href);
    // 検索ページからの移動も全読み込みにする(FullPageNavigation と同じ理由)
    if (isSearchPath(window.location.pathname)) window.location.assign(suggestion.href);
    else router.push(suggestion.href);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!isOpen || suggestions.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (event.key === "Escape") {
      setIsOpen(false);
      setActiveIndex(-1);
    }
  }

  const showDropdown = isOpen && suggestions.length > 0;

  return (
    // action・name は JavaScript の初期化前に送信された場合の受け皿(初期化後は handleSubmit が処理する)。
    <form action="/search/" onSubmit={handleSubmit} className="relative w-full" role="search">
      {/* 既定の地域以外を検索するときは、JavaScript の初期化前に送信されても自治体が引き継がれるようにする */}
      {isOtherMunicipality && <input type="hidden" name="m" value={target.municipalityId} />}
      <div className="flex w-full flex-col gap-2 sm:flex-row">
        <div className="relative w-full">
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            fill="none"
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
          >
            <circle cx="9" cy="9" r="6.5" stroke="currentColor" strokeWidth="1.6" />
            <path d="M13.8 13.8 17.5 17.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          <input
            type="search"
            name="q"
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              setIsOpen(true);
              setWantsSuggestions(true);
              setActiveIndex(-1);
            }}
            onFocus={() => {
              setIsOpen(true);
              setWantsSuggestions(true);
            }}
            onBlur={() => {
              // クリック・タップの選択を先に処理させるため、少し遅らせて閉じる。
              setTimeout(() => setIsOpen(false), 150);
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder ?? "捨てたいものを入力（例：布団、テレビ、モバイルバッテリー）"}
            aria-label="ごみの品目を検索"
            role="combobox"
            aria-expanded={showDropdown}
            aria-controls={listboxId}
            aria-autocomplete="list"
            aria-activedescendant={activeIndex >= 0 ? `${listboxId}-${activeIndex}` : undefined}
            autoComplete="off"
            className="h-11 w-full rounded-lg border border-line bg-field pl-10 pr-3 text-base text-gray-900 sm:h-9 sm:text-sm outline-none placeholder:text-gray-500 focus:border-brand-strong focus:bg-surface focus:ring-1 focus:ring-brand-strong"
          />
        </div>

        <button
          type="submit"
          className="h-11 shrink-0 rounded-lg bg-brand-strong px-4 text-sm font-normal text-white sm:h-9 transition hover:bg-brand-strong-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-strong"
        >
          捨て方を調べる
        </button>
      </div>

      {showDropdown && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute inset-x-0 top-full z-50 mt-1.5 overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm"
        >
          {suggestions.map((suggestion, index) => (
            <li key={suggestion.id} role="presentation">
              <button
                type="button"
                id={`${listboxId}-${index}`}
                role="option"
                aria-selected={index === activeIndex}
                onMouseDown={(event) => {
                  // blur より先に発火させ、選択を確実に処理する。
                  event.preventDefault();
                  handleSelect(suggestion);
                }}
                onMouseEnter={() => setActiveIndex(index)}
                className={`flex w-full flex-col gap-0.5 px-4 py-3 text-left ${
                  index === activeIndex ? "bg-green-50" : "bg-white"
                } ${index > 0 ? "border-t border-gray-100" : ""}`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-gray-900">{suggestion.name}</span>
                  {suggestion.category?.name && (
                    <span className="shrink-0 text-xs text-gray-400">{suggestion.category.name}</span>
                  )}
                </span>
                {suggestion.disposalMethod && suggestion.disposalMethod !== suggestion.category?.name && (
                  <span className="text-xs text-green-700">{suggestion.disposalMethod}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
