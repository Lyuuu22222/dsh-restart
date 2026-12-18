(() => {
  const labels = {
    zh: {
      title: '重启 DeepSeek Harness', cancel: '取消', restart: '重启', busy: '正在重启…',
      checking: '正在检查 Agent 和后台作业…', idle: '未检测到运行中的 Agent、排队消息或后台作业。',
      warning: '请先保存输入。DSH 将正常退出并重新打开。如出现系统提示，请再次确认退出。',
      active: (a, q, j) => `运行中的 Agent（含子任务及等待确认）${a} 个，排队消息 ${q} 条，后台作业 ${j} 个。重启会中断工作，建议等任务完成。`,
      proceed: '仍要重启', changed: '任务状态已变化，请重新确认。',
      conflict: '正在安装插件或已有重启请求，请稍后再试。',
      unavailable: '无法检查任务状态，已停止重启。请稍后重试。',
      failed: '没有完成正常退出。请关闭菜单后重试，或从「应用」退出并手动打开 DSH。',
      ok: '知道了'
    },
    en: {
      title: 'Restart DeepSeek Harness', cancel: 'Cancel', restart: 'Restart', busy: 'Restarting…',
      checking: 'Checking agents and background jobs…', idle: 'No active agents, queued messages or background jobs detected.',
      warning: 'Save your input first. DSH will quit normally and reopen. Confirm the system prompt if it appears.',
      active: (a, q, j) => `Active agents (including subagents and approvals): ${a}. Queued messages: ${q}. Background jobs: ${j}. Restarting interrupts work. Consider waiting for it to finish.`,
      proceed: 'Restart anyway', changed: 'Task status changed. Please review it again.',
      conflict: 'An installation or restart is in progress. Try again later.',
      unavailable: 'Cannot check tasks. Restart stopped. Please try again later.',
      failed: 'Quit was cancelled or unavailable. Close the menu and retry, or quit from the app menu and open DSH manually.',
      ok: 'OK'
    }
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
    control.innerHTML = '<svg viewBox="0 0 32 32" width="18" height="18" aria-hidden="true" stroke="currentColor" fill="none" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M25 9a11.5 11.5 0 1 0 2.4 9M25 2v7h-7"/></svg>'
    bar.append(control)
    const lifetime = new AbortController()
    const { signal } = lifetime
    let busy = false, timer, dialog, spin
    function refresh() {
      control.title = busy ? words().busy : words().title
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

    const post = (action, revision, abort = signal) => fetch('/@lyuuu22222/dsh-restart', {
      method: 'POST', headers: { 'X-Dsh-Restart': action, ...(revision ? { 'X-Dsh-Activity': revision } : {}) },
      signal: AbortSignal.any([abort, AbortSignal.timeout(action === 'confirmed' ? 11000 : 4000)]),
      redirect: 'error'
    })

    function promptUser(error, changed = false) {
      if (dialog || signal.aborted) return
      const copy = words()
      const { title, warning, cancel, restart } = copy
      const check = new AbortController()
      let revision
      const box = document.createElement('dialog')
      dialog = box
      box.setAttribute('aria-label', title)
      box.style.cssText = 'margin:auto;width:min(380px,82vw);border:1px solid #8885;border-radius:18px;padding:24px;background:var(--dsw-alias-bg-base,Canvas);color:var(--dsw-alias-label-primary,CanvasText);box-shadow:0 16px 54px #0003;font:14px/1.65 system-ui'
      const heading = document.createElement('strong')
      heading.style.fontSize = '17px'
      heading.textContent = title
      const body = document.createElement('p')
      body.style.margin = '10px 0 22px'
      body.textContent = error || copy.checking
      body.setAttribute('role', 'status')
      const note = document.createElement('p')
      note.style.margin = '0 0 18px'
      note.hidden = true
      note.textContent = warning
      const actions = document.createElement('div')
      actions.style.cssText = 'display:flex;gap:10px;justify-content:flex-end'
      function action(text, confirm) {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = text
        button.style.cssText = 'cursor:pointer;padding:7px 18px;border-radius:9px;border:1px solid #8885;font:inherit;' +
          (confirm ? 'background:#c72832;color:white' : 'background:transparent;color:inherit')
        button.onclick = () => box.close(confirm ? 'yes' : '')
        actions.append(button)
        return button
      }
      const safe = action(error ? copy.ok : cancel, false)
      if (!error) {
        post('inspect', null, AbortSignal.any([signal, check.signal])).then(async result => {
          if (result.status !== 200) {
            body.textContent = result.status === 409 ? copy.conflict : copy.unavailable
            safe.textContent = copy.ok
            return
          }
          const data = await result.json()
          if (!box.open) return
          const { running, queued, jobs } = data
          if (![running, queued, jobs].every(n => Number.isSafeInteger(n) && n >= 0) ||
              !/^[a-f0-9]{64}$/.test(data.revision)) throw Error('Invalid task status')
          revision = data.revision
          const active = running + queued + jobs > 0
          body.textContent = (changed ? copy.changed + ' ' : '') +
            (active ? copy.active(running, queued, jobs) : copy.idle)
          if (active || changed) body.style.cssText += ';border-left:3px solid #e33b42;padding:10px 12px;background:#e33b4214;font-weight:600'
          note.hidden = false
          action(active ? copy.proceed : restart, true)
        }).catch(() => {
          body.textContent = copy.unavailable
          safe.textContent = copy.ok
        })
      }
      box.onclose = () => {
        check.abort()
        box.remove()
        dialog = null
        if (signal.aborted) return
        control.focus()
        if (box.returnValue === 'yes' && revision) request(revision)
      }
      box.append(heading, body, note, actions)
      document.body.append(box)
      box.showModal()
      safe.focus()
    }

    function recover(error) {
      if (signal.aborted) return
      busy = false
      spin?.cancel()
      refresh()
      promptUser(error, !error)
    }
    async function request(revision) {
      busy = true
      refresh()
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        spin = control.firstChild.animate({ transform: ['rotate(0deg)', 'rotate(360deg)'] }, { duration: 1200, iterations: Infinity })
      }
      try {
        const menu = items()[0]
        if (menu === control || menu?.getAttribute('aria-haspopup') !== 'menu') return recover(words().failed)
        const result = await post('confirmed', revision)
        if (signal.aborted) return
        if (result.status === 412) return recover()
        if (result.status !== 202) return recover(result.status === 409 ? words().conflict : words().failed)
        // Open DSH's own native app menu. The verified helper invokes only Exit.
        menu.click()
        const deadline = Date.now() + 45000
        async function poll() {
          if (signal.aborted) return
          try {
            const response = await post('pending')
            if (response.status === 204) return recover(words().failed)
          } catch { /* Normal while the Host is shutting down. */ }
          if (Date.now() >= deadline) return recover(words().failed)
          timer = setTimeout(poll, 1000)
        }
        timer = setTimeout(poll, 1000)
      } catch { recover(words().failed) }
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
