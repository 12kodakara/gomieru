/** ごみえるのロゴマーク(笑顔のごみ箱)。src/app/icon.svg と同じ図柄。 */
export default function LogoMark({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" fill="none" className={className}>
      <path
        d="M12.5 7.5V6a1.5 1.5 0 0 1 1.5-1.5h4A1.5 1.5 0 0 1 19.5 6v1.5"
        stroke="var(--brand)"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <rect x="5" y="7.5" width="22" height="3.5" rx="1.75" stroke="var(--brand)" strokeWidth="2" />
      <path d="M7.5 11v13.5a3 3 0 0 0 3 3h11a3 3 0 0 0 3-3V11" stroke="var(--brand)" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="12.75" cy="17" r="1.4" fill="var(--brand-strong)" />
      <circle cx="19.25" cy="17" r="1.4" fill="var(--brand-strong)" />
      <path d="M12.5 21q3.5 3.2 7 0" stroke="var(--brand-strong)" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
