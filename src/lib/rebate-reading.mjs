import { BACKCOM_EXPLAINER, BACKCOM_PROFILE_ID, REBATE_GUIDE_SECTIONS, geoGuideUrl } from '../config/geo-hub.mjs';
import { tr as trLang } from './i18n.mjs';
import { bt } from './broker-i18n.mjs';

// [guide, index of the section anchor]; the link texts live in src/data/<code>/ui-brokers.json ("reading.<guide>")
const TOPICS = [
  ['change-ib-existing-account', 3],
  ['rebate-not-received', 0],
  ['xauusd-rebate-cost', 0],
  ['eurusd-rebate-cost', 0],
];
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function rebateReadingLinks(lang) {
  const t = bt(lang);
  return [
    [trLang(BACKCOM_EXPLAINER, lang), t('reading.explainer')],
    ...(['vi', 'en'].includes(lang) ? [[geoGuideUrl(lang, BACKCOM_PROFILE_ID), lang === 'vi'
      ? '10 tiêu chí kiểm tra hoàn phí BackComTrader'
      : '10 ways to check BackComTrader rebates']] : []),
    ...TOPICS.map(([guide, first]) => [
      geoGuideUrl(lang, guide, REBATE_GUIDE_SECTIONS[guide][first]), t(`reading.${guide}`),
    ]),
    [geoGuideUrl(lang, 'methodology'), t('reading.methodology')],
    [`/${lang}/risk-disclaimer`, t('reading.risk')],
  ];
}

export function rebateReadingSection(lang) {
  const title = bt(lang)('reading.title');
  const links = rebateReadingLinks(lang).map(([url, label]) => `<li><a href="${url}">${esc(label)}</a></li>`).join('');
  return `<section id="rebate-guides" aria-labelledby="rebate-guides-title">
    <h2 id="rebate-guides-title">${esc(title)}</h2><ul>${links}</ul>
  </section>`;
}
