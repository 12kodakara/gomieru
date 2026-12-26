import type { SourceAttributionView } from "@/lib/sourceAttribution";

const linkClass = "text-green-700 underline underline-offset-2 hover:text-green-800";

function ExternalLink({ href, children }: { href: string; children: string }) {
  return (
    <>
      <a href={href} target="_blank" rel="noopener noreferrer" className={linkClass}>
        {children}
        <span aria-hidden="true"> ↗</span>
      </a>
      <span className="sr-only">(外部サイトが新しいタブで開きます)</span>
    </>
  );
}

/** オープンライセンス(CC BY 4.0 など)の資料の帰属表示。対象の出典がある場合だけ使う。 */
export default function SourceAttribution({ sources }: { sources: SourceAttributionView[] }) {
  return (
    <ul className="mt-2 space-y-2 text-xs leading-relaxed text-gray-600">
      {sources.map((s) => (
        <li key={s.url}>
          出典：{s.publisher}「<ExternalLink href={s.url}>{s.title}</ExternalLink>」（
          <ExternalLink href={s.license_url}>{s.license}</ExternalLink>）
          {s.modified ? "を編集・加工して掲載しています。" : "（内容の変更なし）"}
          {s.attribution && <span className="block">{s.attribution}</span>}
        </li>
      ))}
    </ul>
  );
}
