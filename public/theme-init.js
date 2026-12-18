// Applies the saved light or dark theme before first paint. A file, not inline, so the CSP allows it.
(function() {
  try {
    var saved = localStorage.getItem('assignx_theme');
    var isDark = saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {}
})();
