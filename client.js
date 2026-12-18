(() => {
  const labels = {
    zh: ['重启 DeepSeek Harness', '将强制关闭桌面应用并以默认参数重新启动。运行中的任务会中断，未保存的内容可能丢失。', '取消', '重启', '正在重启…', '正在安装插件或已有重启请求，请稍后再试。', '未能完成重启，请检查桌面版和 PowerShell 是否可用。'],
    en: ['Restart DeepSeek Harness', 'This will force the desktop app to close and reopen with default options. Running tasks will stop and unsaved work may be lost.', 'Cancel', 'Restart', 'Restarting…', 'An installation or restart is in progress. Try again later.', 'Restart failed. Check the desktop app and PowerShell availability.']
  }
  const words = () => document.documentElement.lang.toLowerCase().startsWith('zh') ? labels.zh : labels.en

  function attach() {
    let current, remove
    function sync() {
      const bar = document.querySelector('[data-windows-menu]')?.shadowRoot?.querySelector('[role=menubar]')
      if (bar !== current) {
        remove?.()
        current = bar
        remove = bar && mount(bar)
      }
      remove?.refresh()
    }
    const watcher = new MutationObserver(sync)
    watcher.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'], childList: true })
    if (document.body) watcher.observe(document.body, { childList: true })
    sync()
    return () => {
      watcher.disconnect()
      remove?.()
    }
  }

  function mount(bar) {
    const control = document.createElement('button')
    control.type = 'button'
    control.setAttribute('role', 'menuitem')
    control.setAttribute('aria-haspopup', 'dialog')
    control.tabIndex = -1
    control.style.cssText = 'width:28px;padding:5px;display:grid;place-items:center'
    control.innerHTML = '<svg viewBox="0 0 32 32" width="18" height="18" aria-hidden="true" stroke="currentColor" fill="none" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M25 9a11.5 11.5 0 1 0 2.4 9M25 2v7h-7M16 11v6"/></svg>'
    bar.append(control)
    const lifetime = new AbortController()
    const { signal } = lifetime
    let busy = false, timer, dialog, spin
    function refresh() {
      control.title = words()[busy ? 4 : 0]
      control.setAttribute('aria-label', control.title)
      control.setAttribute('aria-disabled', String(busy))
    }

    // Include the extra action in the title bar's single tab stop.
    function items() {
      return [...bar.querySelectorAll('button[role=menuitem]:enabled')]
    }
    function select(item) {
      for (const button of items()) button.tabIndex = button === item ? 0 : -1
    }
    bar.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return
      const buttons = items()
      const index = buttons.indexOf(event.target)
      if (index < 0) return
      event.preventDefault()
      event.stopPropagation()
      const step = event.key === 'ArrowRight' ? 1 : -1
      const next = buttons[(index + step + buttons.length) % buttons.length]
      select(next)
      next.focus()
    }, { signal, capture: true })
    bar.addEventListener('focusin', event => {
      if (items().includes(event.target)) select(event.target)
    }, { signal })

    function promptUser(error) {
      if (dialog || signal.aborted) return
      const [title, warning, cancel, restart] = words()
      const box = document.createElement('dialog')
      dialog = box
      box.setAttribute('aria-label', title)
      box.style.cssText = 'margin:auto;width:min(380px,82vw);border:1px solid #8885;border-radius:18px;padding:24px;background:var(--dsw-alias-bg-base,Canvas);color:var(--dsw-alias-label-primary,CanvasText);box-shadow:0 16px 54px #0003;font:14px/1.65 system-ui'
      const heading = document.createElement('strong')
      heading.style.fontSize = '17px'
      heading.textContent = title
      const body = document.createElement('p')
      body.style.margin = '10px 0 22px'
      body.textContent = error || warning
      const actions = document.createElement('div')
      actions.style.cssText = 'display:flex;gap:10px;justify-content:flex-end'
      function action(text, confirm) {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = text
        button.style.cssText = 'cursor:pointer;padding:7px 18px;border-radius:9px;border:1px solid #8885;font:inherit;' +
          (confirm ? 'background:#126957;color:white' : 'background:transparent;color:inherit')
        button.onclick = () => box.close(confirm ? 'yes' : '')
        actions.append(button)
        return button
      }
      const safe = action(error ? 'OK' : cancel, false)
      if (!error) action(restart, true)
      box.onclose = () => {
        box.remove()
        dialog = null
        if (signal.aborted) return
        control.focus()
        if (box.returnValue === 'yes') request()
      }
      box.append(heading, body, actions)
      document.body.append(box)
      box.showModal()
      safe.focus()
    }

    function recover(index) {
      if (signal.aborted) return
      busy = false
      spin?.cancel()
      refresh()
      promptUser(words()[index])
    }
    async function request() {
      busy = true
      refresh()
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        spin = control.firstChild.animate({ transform: ['rotate(0deg)', 'rotate(360deg)'] }, { duration: 1200, iterations: Infinity })
      }
      try {
        const result = await fetch('/@lyuuu22222/dsh-restart', {
          method: 'POST', headers: { 'X-Dsh-Restart': 'confirmed' },
          signal: AbortSignal.any([signal, AbortSignal.timeout(11000)]), redirect: 'error'
        })
        if (signal.aborted) return
        if (result.status !== 202) return recover(result.status === 409 ? 5 : 6)
        timer = setTimeout(() => recover(6), 12000)
      } catch { recover(6) }
    }
    control.onclick = () => { if (!busy) promptUser() }
    function unmount() {
      lifetime.abort()
      clearTimeout(timer)
      spin?.cancel()
      dialog?.remove()
      control.remove()
      if (!items().some(item => item.tabIndex === 0) && items().length) select(items()[0])
    }
    unmount.refresh = refresh
    return unmount
  }

  window.__ModuleLoader__.load({
    id: '@lyuuu22222/dsh-restart',
    factory() {
      return { inject: [], apply(ctx) {
        if (location.protocol === 'dsh-app:' && location.hostname === 'app') {
          ctx.effect(attach)
        }
      } }
    }
  })
})()
