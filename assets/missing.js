(() => {
  const path = location.pathname;
  let clean = path;
  try {
    clean = decodeURIComponent(path).replace(/[\s\u00ad\u200b-\u200f\u2060\ufeff]+$/u, '');
  } catch {}
  const home = clean === '/' || clean === '/index.html' ? '/index.html'
    : clean === '/en' || clean === '/en/' || clean === '/en/index.html' ? '/en/index.html' : '';
  if (home && path !== home) {
    location.replace(home + location.hash);
  } else if (path.startsWith('/en/') && path !== '/en/404.html' && !document.documentElement.lang.startsWith('en')) {
    location.replace('/en/404.html');
  }
})();
