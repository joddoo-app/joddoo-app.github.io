if (location.pathname.startsWith('/en/') && !document.documentElement.lang.startsWith('en')) {
  location.replace('/en/404.html');
}
