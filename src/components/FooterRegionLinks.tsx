"use client";

import Link from "next/link";
import { regionLinkAttrs, useCurrentRegion } from "./RegionContext";

/** フッターの地域のリンク(表示中の自治体。地域がなければ出さない。他の自治体で補わない) */
export default function FooterRegionLinks() {
  const { region, isStatic } = useCurrentRegion();
  if (!region) return null;
  return (
    <>
      {region.prefectureName && region.prefecturePath && (
        <Link href={region.prefecturePath} className="hover:text-green-700" {...regionLinkAttrs(isStatic)}>
          {region.prefectureName}
        </Link>
      )}
      <Link href={region.municipalityPath} className="hover:text-green-700" {...regionLinkAttrs(isStatic)}>
        {region.municipalityName}
      </Link>
    </>
  );
}
