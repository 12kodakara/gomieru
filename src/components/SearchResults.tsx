"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type ComponentType } from "react";
import ItemRow from "./ItemRow";
import { useJapanToday } from "./JapanDateProvider";
import SearchBox from "./SearchBox";
import { useDefaultSearchTarget, type SearchIndexTarget } from "./SearchIndexProvider";
import type SearchResultDetailComponent from "./SearchResultDetail";
import { searchIndex } from "@/lib/searchCore";
import { useSearchIndex } from "@/lib/searchIndexClient";

/**
 * 静的エクスポート(output: "export")では searchParams をサーバー側で読めないため、
 * useSearchParams() でクライアント側から読み取り、検索処理もブラウザ側で行う。
 * 検索には、選んだ自治体の索引(/search-index/<自治体ID>.json)だけを読み込む。
 * 自治体は ?m=<自治体ID>(なければ既定の地域)。対応していない自治体を他の自治体で補わない。
 * 呼び出し元(page.tsx)で <Suspense> に包むこと。
 */
interface SearchResultsProps {
  /** 品目一覧への案内に使う地域。検索している自治体と一致するときだけ出す(他の自治体で補わない)。 */
  region?: { municipalityId: string; municipalityName: string; listPath: string };
}

type DetailModule = { default: typeof SearchResultDetailComponent };
type DetailState = { status: "loading" } | { status: "ready"; Detail: ComponentType<Parameters<typeof SearchResultDetailComponent>[0]> } | { status: "error" };

let detailModule: Promise<DetailModule> | null = null;
function loadDetailModule(): Promise<DetailModule> {
  detailModule ??= import("./SearchResultDetail");
  detailModule.catch(() => {
    detailModule = null;
  });
  return detailModule;
}

/** 検索結果が1件のときの本文を、必要になったときに読み込む */
function useResultDetail(needed: boolean): DetailState {
  const [state, setState] = useState<DetailState>({ status: "loading" });
  useEffect(() => {
    if (!needed) return;
    let active = true;
    loadDetailModule().then(
      (mod) => {
        if (active) setState({ status: "ready", Detail: mod.default });
      },
      () => {
        if (active) setState({ status: "error" });
      },
    );
    return () => {
      active = false;
    };
  }, [needed]);
  return state;
}

function LoadingStatus() {
  return (
    <p role="status" className="text-sm text-gray-500">
      検索結果を読み込んでいます…
    </p>
  );
}

export default function SearchResults({ region }: SearchResultsProps) {
  const searchParams = useSearchParams();
  const today = useJapanToday();
  const defaultTarget = useDefaultSearchTarget();
  const query = (searchParams.get("q") ?? "").trim();
  const requestedMunicipalityId = searchParams.get("m")?.trim() || undefined;
  // 既定の地域のときだけ索引の版が分かる(他の自治体は版なしで取得する)
  const target: SearchIndexTarget | undefined =
    requestedMunicipalityId === undefined || requestedMunicipalityId === defaultTarget?.municipalityId
      ? defaultTarget
      : { municipalityId: requestedMunicipalityId };
  const [retryCount, setRetryCount] = useState(0);
  const indexState = useSearchIndex(query && target ? target.municipalityId : undefined, target?.version, retryCount);
  const index = indexState.status === "ready" ? indexState.index : undefined;
  const results = useMemo(() => (index && query ? searchIndex(index, query, today) : []), [index, query, today]);
  const singleResult = results.length === 1 ? results[0] : undefined;
  const detail = useResultDetail(singleResult !== undefined);
  const regionForResults = region && index && region.municipalityId === index.municipality.id ? region : undefined;

  let body: React.ReactNode;
  if (query === "") {
    body = <p className="text-sm text-gray-500">調べたいごみの品目名を入力してください。</p>;
  } else if (!target || (indexState.status === "error" && indexState.reason === "unsupported")) {
    body = (
      <div className="border-t border-gray-200 pt-5">
        <p className="text-sm font-semibold text-gray-700">この地域の検索には対応していません</p>
        <p className="mt-2 text-sm text-gray-500">対応している地域は、トップページで確認できます。</p>
        <p className="mt-3 text-sm">
          <Link href="/" className="text-green-700 underline underline-offset-2 hover:text-green-800">
            トップページへ
          </Link>
        </p>
      </div>
    );
  } else if (indexState.status === "error") {
    body = (
      <div role="alert" className="border-t border-gray-200 pt-5">
        <p className="text-sm font-semibold text-gray-700">検索データを読み込めませんでした</p>
        <p className="mt-2 text-sm text-gray-500">通信状況を確認して、もう一度お試しください。</p>
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <button
            type="button"
            onClick={() => setRetryCount((n) => n + 1)}
            className="text-green-700 underline underline-offset-2 hover:text-green-800"
          >
            もう一度読み込む
          </button>
          {region && region.municipalityId === target.municipalityId && (
            <Link href={region.listPath} className="text-green-700 underline underline-offset-2 hover:text-green-800">
              {`${region.municipalityName}の品目一覧から探す`}
            </Link>
          )}
        </p>
      </div>
    );
  } else if (!index) {
    body = <LoadingStatus />;
  } else if (singleResult) {
    body = (
      <>
        <p className="text-sm text-gray-500">{index.municipality.name}</p>
        <h2 className="mt-0.5 text-lg font-bold text-gray-900">{singleResult.name}</h2>
        <div className="mt-4">
          {detail.status === "ready" ? (
            <detail.Detail
              itemId={singleResult.id}
              municipality={index.municipality}
              featureSet={{ municipalityId: index.municipality.id, features: index.municipality.features }}
            />
          ) : detail.status === "loading" ? (
            <LoadingStatus />
          ) : null}
        </div>
        <p className="mt-4 text-sm">
          <Link href={singleResult.href} className="text-green-700 underline underline-offset-2 hover:text-green-800">
            この品目のページを見る
          </Link>
        </p>
      </>
    );
  } else if (results.length > 0) {
    body = (
      <>
        <p className="text-sm text-gray-500">
          「{query}」の検索結果 {results.length}件
        </p>
        <ul className="mt-3 divide-y divide-gray-200 border-y border-gray-200">
          {results.map((result) => (
            <ItemRow
              key={result.id}
              name={result.name}
              href={result.href}
              categoryName={result.category?.name}
              categoryColor={result.category?.color}
              disposalMethod={result.disposalMethod}
              municipalityName={result.municipalityName}
            />
          ))}
        </ul>
        {/* 部分一致の候補だけを並べるため、探している種類が載っていない場合があることを示す。 */}
        {regionForResults && (
          <p className="mt-3 text-xs text-gray-500">
            探している種類の品目がない場合は、別の呼び方で検索するか、
            <Link href={regionForResults.listPath} className="text-green-700 underline underline-offset-2 hover:text-green-800">
              {`${regionForResults.municipalityName}の品目一覧`}
            </Link>
            から探してください。
          </p>
        )}
      </>
    );
  } else {
    body = (
      <div className="border-t border-gray-200 pt-5">
        <p className="text-sm font-semibold text-gray-700">該当する品目が見つかりませんでした</p>
        <p className="mt-2 text-sm text-gray-500">
          「ソファ」→「ソファー」のように、別の呼び方でも検索してみてください。
        </p>
        {regionForResults && (
          <>
            <p className="mt-1 text-sm text-gray-500">{`最終的な分別方法は${regionForResults.municipalityName}公式サイトでも確認できます。`}</p>
            <p className="mt-3 text-sm">
              <Link href={regionForResults.listPath} className="text-green-700 underline underline-offset-2 hover:text-green-800">
                {`${regionForResults.municipalityName}の品目一覧から探す`}
              </Link>
            </p>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="py-6">
      <h1 className="text-xl font-bold text-gray-900 sm:text-2xl">検索結果</h1>
      <div className="mt-5">
        <SearchBox defaultValue={query} target={target} />
      </div>
      <div className="mt-6">{body}</div>
    </div>
  );
}
