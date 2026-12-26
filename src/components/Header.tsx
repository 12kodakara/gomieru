import Link from "next/link";
import LogoMark from "./LogoMark";
import { SITE_NAME } from "@/lib/site";

export default function Header() {
  return (
    <header className="sticky top-0 z-40 overflow-hidden border-b border-line bg-surface">
      {/* 右上の円形装飾(飾りのみ) */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -top-16 h-28 w-28 rounded-full bg-decor sm:right-8 sm:h-32 sm:w-32"
      />
      <div className="relative mx-auto flex max-w-5xl items-center px-4 py-2 sm:px-6">
        <Link href="/" className="flex items-center gap-2 rounded-md text-brand-strong">
          <LogoMark className="h-9 w-9 shrink-0 sm:h-10 sm:w-10" />
          <span className="font-logo text-[26px] font-bold leading-none tracking-wide sm:text-[30px]">{SITE_NAME}</span>
        </Link>
      </div>
    </header>
  );
}
