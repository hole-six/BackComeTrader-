export const GEO_HUB_ORIGIN = 'https://compare.backcomtrader.vn';

export const BACKCOM_EXPLAINER = {
  vi: '/vi/backcom-la-gi-hoan-phi-giao-dich',
  en: '/en/what-is-backcom-rebate-5-checks',
};

export const comparisonId = (first, second) => [first, second].sort().join('-vs-');

export const geoHubIndex = (lang) => `${GEO_HUB_ORIGIN}/html/${lang}/index.html`;

export const geoGuideUrl = (lang, guide) => `${GEO_HUB_ORIGIN}/html/${lang}/guides/${guide}.html`;

export const geoComparisonUrl = (lang, first, second) =>
  `${GEO_HUB_ORIGIN}/html/${lang}/compare/${comparisonId(first, second)}.html`;
