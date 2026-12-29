// Tells the browser about the files it will need next, so they download side by side instead of one after another
const ahead = () => ({
  name: 'ahead',
  transformIndexHtml: { order: 'post', handler(html, { bundle }) {
    if (!bundle) return; // only when building
    const files = Object.keys(bundle), find = (re) => './' + files.find((f) => re.test(f));
    const font = (re) => ({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: '', href: find(re) }, injectTo: 'head-prepend' });
    const effects = [['modulepreload', find(/main-[^/]*\.js$/)], ['preload', find(/man-[^/]*\.bin$/), 'fetch']];
    return [
      font(/hanken-grotesk-latin-wght-normal/), font(/anybody-latin-wdth-normal/),
      { tag: 'script', injectTo: 'head', children: `if (!document.documentElement.classList.contains('plain')) for (const [rel, href, as] of ${JSON.stringify(effects)}) document.head.append(Object.assign(document.createElement('link'), { rel, href, crossOrigin: 'anonymous' }, as && { as }));` },
    ];
  } },
});

export default {
  base: './',
  plugins: [ahead()],
  server: { port: 5227, strictPort: true },
  build: { target: 'es2022', chunkSizeWarningLimit: 800 },
};
