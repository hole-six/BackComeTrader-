import { appPage } from './app/_shell.mjs';

const css = ['/assets/css/editorial.css'];
const body = '<main id="main" class="bct-editorial"><!--BCT-EDITORIAL-ENTRY--></main>';

export default async function editorialShells(ctx) {
  return ctx.langs.flatMap((lang) => {
    const academy = appPage(ctx, {
      lang, path: '/hoc-vien', title: 'BCT_EDITORIAL_TITLE', description: 'BCT_EDITORIAL_DESCRIPTION',
      css, body: '<div class="bct-editorial"><!--BCT-EDITORIAL-ENTRY--></div>',
    });
    const html = ctx.renderPage({
      lang, url: '/BCT_EDITORIAL_URL', title: 'BCT_EDITORIAL_TITLE', description: 'BCT_EDITORIAL_DESCRIPTION',
      css, body, head: '<meta name="robots" content="noindex" data-editorial-template>',
    });
    return [{ ...academy, url: `/_editorial/${lang}/academy` }, { html, url: `/_editorial/${lang}/public` }];
  });
}
