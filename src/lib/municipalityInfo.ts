import { getMunicipalityProfile } from "./municipalityProfile";

/**
 * 自治体ページの「基本情報」表に表示する参考情報。
 * 値は自治体マスターの管理情報(data/municipality-profiles.json)から取り出す。
 * 必要な項目が1つでも欠けている自治体には何も返さない(他の自治体の値で補わない)。
 */
export interface MunicipalityBasicInfo {
  officialSiteUrl: string;
  wasteSortingSiteUrl: string;
  wasteSortingSiteName: string;
  contactName: string;
  contactPhone: string;
}

export function getMunicipalityBasicInfo(municipalityId: string): MunicipalityBasicInfo | undefined {
  const p = getMunicipalityProfile(municipalityId);
  if (!p?.official_site_url || !p.waste_info_url || !p.waste_info_name || !p.contact?.name || !p.contact.phone) {
    return undefined;
  }
  return {
    officialSiteUrl: p.official_site_url,
    wasteSortingSiteUrl: p.waste_info_url,
    wasteSortingSiteName: p.waste_info_name,
    contactName: p.contact.name,
    contactPhone: p.contact.phone,
  };
}
