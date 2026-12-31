"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { analytics, MEASUREMENT_ID } from "@/lib/analytics";

function PageViewTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  useEffect(() => {
    analytics.syncPage();
  }, [pathname, searchParams]);
  return null;
}

/** 測定IDのないビルドでは何も出力しない。useSearchParams を使うので Suspense で包む。 */
export default function Analytics() {
  if (!MEASUREMENT_ID) return null;
  return (
    <Suspense fallback={null}>
      <PageViewTracker />
    </Suspense>
  );
}
