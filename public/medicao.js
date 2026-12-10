(() => {
  if (window.parent === window) return
  const id = new URLSearchParams(location.search).get('id')
  if (!id || !/^G-[A-Z0-9]{5,20}$/.test(id)) return
  const pages = new Set(['/', '/colecao', '/roupas', '/calcados', '/cases', '/faq', '/privacidade', '/produto'])
  let configured = false
  let lastPath
  window.addEventListener('message', event => {
    if (event.origin !== location.origin || event.source !== window.parent) return
    if (event.data?.type !== 'lk-page-view' || !pages.has(event.data.path) || typeof event.data.title !== 'string') return
    const { path, title } = event.data
    const page = { page_location: location.origin + path, page_title: title, page_referrer: '' }
    if (!configured) {
      configured = true
      window.dataLayer = []
      window.gtag = function () { window.dataLayer.push(arguments) }
      window.gtag('consent', 'default', {
        analytics_storage: 'granted', ad_storage: 'denied',
        ad_user_data: 'denied', ad_personalization: 'denied',
      })
      window.gtag('js', new Date())
      window.gtag('config', id, {
        ...page, send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false,
      })
      const script = document.createElement('script')
      script.async = true
      script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id
      document.head.append(script)
    }
    if (lastPath !== path) window.gtag('event', 'page_view', page)
    lastPath = path
  })
})()
