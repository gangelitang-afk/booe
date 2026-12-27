// Run before styles load so the first painted frame already has the selected skin.
(() => {
  const root = document.documentElement
  const key = 'booe.skin'
  const valid = value => ['warm', 'night'].includes(value)
  const requested = new URLSearchParams(location.search).get('skin')
  function stored() {
    try { return localStorage.getItem(key) } catch { return null }
  }
  function apply(value) {
    const skin = valid(value) ? value : 'warm'
    root.dataset.skin = skin
    const button = document.getElementById('theme')
    if (button) {
      button.setAttribute('aria-checked', skin === 'night')
      button.title = skin === 'night' ? '切换到暖昼' : '切换到夜幕'
    }
  }
  function select(skin) {
    apply(skin)
    try { localStorage.setItem(key, skin) } catch {}
    const url = new URL(location.href)
    if (url.searchParams.has('skin')) {
      url.searchParams.set('skin', skin)
      try { history.replaceState(history.state, '', url) } catch {}
    }
  }
  if (valid(requested)) select(requested)
  else apply(stored())
  document.addEventListener('DOMContentLoaded', () => {
    apply(root.dataset.skin)
    const mast = document.querySelector('.mast')
    if (mast) {
      document.addEventListener('keydown', event => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
          event.preventDefault()
          location.assign('lab.html#search')
        }
      })
      mast.querySelector('.toc-link')?.addEventListener('click', () => {
        document.querySelector('#contents').open = true
      })
    }
    document.getElementById('theme').onclick = () => {
      const swap = () => select(root.dataset.skin === 'night' ? 'warm' : 'night')
      if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches)
        document.startViewTransition(swap)
      else swap()
    }
  })
  addEventListener('pageshow', e => {
    if (e.persisted && valid(stored())) select(stored())
  })
})()
