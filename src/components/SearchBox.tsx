"use client";

import { useRouter } from "next/navigation";
import { useJapanToday } from "./JapanDateProvider";
import { useId, useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
import { getSuggestionIndex, isSearchDisambiguationExcluded, normalizeQuery, type SearchSuggestion } from "@/lib/search";

// 品目データは小規模(100件程度)なため、モジュール読み込み時に一度だけ生成して使い回す。
// レンダー中にrefへ書き込むと react-hooks/refs に抵触するため、ここでキャッシュする。
// 制度変更の施行日をまたぐと内容が変わるため、日付が変わったときだけ作り直す。
let cachedSuggestionIndex: { today: string; suggestions: SearchSuggestion[] } | null = null;
function loadSuggestionIndex(today: string): SearchSuggestion[] {
  if (cachedSuggestionIndex?.today !== today) {
    cachedSuggestionIndex = { today, suggestions: getSuggestionIndex(today) };
  }
  return cachedSuggestionIndex.suggestions;
}

interface SearchBoxProps {
  placeholder?: string;
  defaultValue?: string;
}

const MAX_SUGGESTIONS = 8;

export default function SearchBox({ placeholder, defaultValue }: SearchBoxProps) {
  const [value, setValue] = useState(defaultValue ?? "");
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const listboxId = useId();
  const router = useRouter();
  const today = useJapanToday();

  const suggestions = useMemo(() => {
    const query = normalizeQuery(value);
    if (!query) return [];

    // スコアが低いほど優先表示: 0=name完全一致 1=name前方一致 2=nameに含む
    // 3=aliasに一致 のみ。いずれにも一致しない候補は除外する。
    const matches: { suggestion: SearchSuggestion; score: number }[] = [];
    for (const suggestion of loadSuggestionIndex(today)) {
      if (isSearchDisambiguationExcluded(suggestion.id, query)) continue;
      const name = normalizeQuery(suggestion.name);
      if (name === query) {
        matches.push({ suggestion, score: 0 });
      } else if (name.startsWith(query)) {
        matches.push({ suggestion, score: 1 });
      } else if (name.includes(query)) {
        matches.push({ suggestion, score: 2 });
      } else if (suggestion.aliases.some((alias) => normalizeQuery(alias).includes(query))) {
        matches.push({ suggestion, score: 3 });
      }
    }

    return matches
      .sort((a, b) => a.score - b.score)
      .map(({ suggestion }) => suggestion)
      .slice(0, MAX_SUGGESTIONS);
  }, [value, today]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (activeIndex >= 0 && suggestions[activeIndex]) {
      router.push(suggestions[activeIndex].href);
      setIsOpen(false);
      return;
    }
    const query = value.trim();
    if (!query) return;
    setIsOpen(false);
    router.push(`/search?q=${encodeURIComponent(query)}`);
  }

  function handleSelect(suggestion: SearchSuggestion) {
    setIsOpen(false);
    setActiveIndex(-1);
    router.push(suggestion.href);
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
              setActiveIndex(-1);
            }}
            onFocus={() => setIsOpen(true)}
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
                  {suggestion.categoryName && (
                    <span className="shrink-0 text-xs text-gray-400">{suggestion.categoryName}</span>
                  )}
                </span>
                {suggestion.disposalMethod && suggestion.disposalMethod !== suggestion.categoryName && (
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
