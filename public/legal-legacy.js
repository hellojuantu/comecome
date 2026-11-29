function redirectLegacyLanguage() {
  if (location.hash === '#zh')
    location.replace(document.querySelector('link[hreflang="zh-CN"]').href)
  else if (location.hash === '#en')
    history.replaceState(null, '', location.pathname + location.search)
}

redirectLegacyLanguage()
window.addEventListener('hashchange', redirectLegacyLanguage)
