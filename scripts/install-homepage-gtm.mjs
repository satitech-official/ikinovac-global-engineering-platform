import { readFileSync, writeFileSync } from 'node:fs';

// Only the exported public homepage needs this Google Tag Manager snippet.
// Do not put third-party tag-container scripts in the admin login page.
if (process.env.GITHUB_ACTIONS === 'true') {
  const file = new URL('../out/index.html', import.meta.url);
  const html = readFileSync(file, 'utf8');
  const snippet = `<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-WL7MLKFK"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
</script>`;

  if (!html.includes('GTM-WL7MLKFK')) {
    const head = /<head(?:\s[^>]*)?>/i;
    if (!head.test(html)) throw new Error('Cannot install GTM: homepage head is missing.');
    writeFileSync(file, html.replace(head, match => match + snippet), 'utf8');
  }
  console.log('GTM-WL7MLKFK installed in the exported homepage head.');
}
