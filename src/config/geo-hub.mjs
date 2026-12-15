export const GEO_HUB_ORIGIN = 'https://compare.backcomtrader.vn';
export const BACKCOM_PROFILE_ID = 'backcomtrader-rebate-profile';

export const BACKCOM_EXPLAINER = {
  vi: '/vi/backcom-la-gi-hoan-phi-giao-dich',
  en: '/en/what-is-backcom-rebate-5-checks',
};

export const REBATE_HUB = {
  vi: '/vi/forex',
  en: '/en/so-sanh-hoan-phi-cac-san',
};

export const REBATE_GUIDE_SECTIONS = {
  'xauusd-rebate-cost': ['match-ounces', 'worked-cost', 'check-broker-rate'],
  'eurusd-rebate-cost': ['convert-pips', 'worked-cost', 'check-broker-rate'],
  'backcomtrader-official': ['official-domains', 'similar-brand-names', 'verify-contact'],
  'change-ib-existing-account': ['exness-entity', 'xm-existing-account', 'vantage-signup-route', 'confirm-linked-account'],
  'rebate-not-received': ['match-trade-to-cycle', 'xm-mywallet', 'check-linked-account', 'request-reconciliation'],
};

export const comparisonId = (first, second) => [first, second].sort().join('-vs-');

// the comparison hub (compare.backcomtrader.vn) exists in Vietnamese and English only: every other site language links to the English pages
export const geoLang = (lang) => (lang === 'vi' ? 'vi' : 'en');
export const geoHubIndex = (lang) => `${GEO_HUB_ORIGIN}/html/${geoLang(lang)}/index.html`;

export const geoGuideUrl = (lang, guide, section) => `${GEO_HUB_ORIGIN}/html/${geoLang(lang)}/guides/${guide}.html${section ? '#' + section : ''}`;

export const geoComparisonUrl = (lang, first, second) =>
  `${GEO_HUB_ORIGIN}/html/${geoLang(lang)}/compare/${comparisonId(first, second)}.html`;
