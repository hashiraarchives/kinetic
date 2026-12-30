import { audio } from './audioService.js'
export function bind(canvas, game) {
  document.addEventListener('pointerdown', () => audio.unlock(), true)
  const keys = game.player.keys
  const locked = () => document.pointerLockElement === canvas
  const taps = {}
  let lastTap = -Infinity,
    unsupported = typeof canvas.requestPointerLock !== 'function'
  const clear = () => {
    for (const k in keys) delete keys[k]
    lastTap = -Infinity
    taps.KeyA = taps.KeyD = -Infinity
  }
  function lock() {
    if (locked()) return
    if (typeof canvas.requestPointerLock !== 'function') {
      fallback(true)
      return
    }
    try {
      canvas.requestPointerLock()?.catch(() => fallback(false))
    } catch {
      fallback(false)
    }
  }
  function fallback(permanent = false) {
    if (locked()) return
    if (permanent) unsupported = true
    game.hint.textContent = permanent
      ? 'Arrow keys to look · Mouse capture unavailable'
      : 'Click to capture mouse · Arrow keys also look'
    game.hint.hidden = false
  }
  function release() {
    clear()
    if (locked()) document.exitPointerLock()
  }
  document.addEventListener('pointerlockchange', () => {
    if (!locked() && !game.paused && !game.chatting) game.menu('pause')
    game.hint.hidden = locked() || game.chatting
  })
  document.addEventListener('pointerlockerror', () => fallback(false))
  window.addEventListener('blur', () => {
    clear()
    if (!game.paused && !game.chatting && (locked() || unsupported))
      game.menu('pause')
  })
  window.addEventListener('keydown', (e) => {
    if (game.busy) return
    let k = e.code
    if (
      !game.paused &&
      game.mode === 'Creative' &&
      (e.ctrlKey || e.metaKey) &&
      !e.altKey &&
      !['INPUT', 'SELECT'].includes(e.target.tagName)
    ) {
      if (k === 'KeyZ') {
        e.preventDefault()
        game.undoRedo(e.shiftKey)
        return
      }
      if (k === 'KeyY') {
        e.preventDefault()
        game.undoRedo(true)
        return
      }
    }
    if (
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      ['INPUT', 'SELECT'].includes(e.target.tagName)
    )
      return
    if (k === 'Escape' || k === 'KeyM') {
      if (!e.repeat) {
        if (game.paused) game.resume()
        else game.menu(k === 'Escape' ? 'pause' : 'modes')
      }
      return
    }
    if (k === 'KeyU' && !e.repeat) {
      if (game.page === 'wardrobe') game.resume()
      else if (!game.paused && !game.chatting) game.menu('wardrobe')
      return
    }
    if (k === 'KeyP' && !e.repeat) {
      if (game.page === 'social') game.resume()
      else if (!game.paused && !game.chatting) game.menu('social')
      return
    }
    if (game.paused || game.chatting) return
    if ((k === 'KeyT' || k === 'Slash') && !e.repeat) {
      e.preventDefault()
      game.chat?.openBox(k === 'Slash' ? '/' : '')
      return
    }
    const exprMap = {
      KeyG: 'happy',
      KeyH: 'fierce',
      KeyJ: 'surprised',
      KeyK: 'smirk',
      KeyL: 'wink',
      KeyN: 'neutral',
    }
    if (exprMap[k] && !e.repeat) {
      game.setExpression(exprMap[k])
      return
    }
    if (k === 'Space' || k.startsWith('Arrow')) e.preventDefault()
    if (e.repeat) return
    if (k === 'KeyE' && game.rooftop.use()) return
    if (k === 'KeyE' && game.useTrainingPedestal()) return
    if (k === 'KeyE' && game.adventure && game.combat.collect()) return
    keys[k] = true
    const leftRight = k === 'KeyA' || k === 'KeyD'
    if (
      !keys.rmb &&
      (leftRight ||
        ['KeyW', 'KeyS', 'KeyC', 'ShiftLeft', 'ShiftRight'].includes(k))
    ) {
      const now = performance.now(),
        twice = leftRight && now - taps[k] < 240
      if (leftRight) taps[k] = now
      if (twice || (game.player.sprint && keys.KeyC)) {
        const side = twice
          ? k === 'KeyA'
            ? -1
            : 1
          : +!!keys.KeyD - !!keys.KeyA
        if (game.player.dash(side, twice ? 0 : +!!keys.KeyW - !!keys.KeyS))
          taps[k] = -Infinity
      }
    }
    if (k === 'Space') {
      const now = performance.now()
      if (
        game.mode === 'Creative' &&
        now - lastTap < 300 &&
        !game.player.action
      ) {
        game.player.toggleFlight()
        lastTap = -Infinity
      } else {
        game.player.jump = 0.14
        lastTap = now
      }
    }
    if (k === 'KeyV') game.first = !game.first
    if (k === 'KeyX') game.player.toggleProne(game.blocks)
    if (k === 'KeyR') game.reset()
    if (k === 'KeyB') game.toggleControls()
    if (k === 'KeyQ' && game.mode === 'Creative') game.builder.rotate()
    if (k === 'KeyZ' && game.mode === 'Creative') game.undoRedo(false)
    if (k === 'KeyY' && game.mode === 'Creative') game.undoRedo(true)
    if ((k === 'KeyQ' || k === 'KeyF') && game.adventure) game.combat.parry()
    if ((k === 'KeyQ' || k === 'KeyF') && game.arenaMode) game.sumo.parry()
    if (/^Digit[1-9]$/.test(k)) game.select(+k.slice(-1))
    if (k === 'Digit0' && game.mode === 'Creative') game.select(10)
    if (k === 'Minus' && game.mode === 'Creative') game.select(11)
    if (k === 'Enter') game.advance()
    if (keys.rmb && ['KeyC', 'KeyA', 'KeyD'].includes(k)) game.player.trick(k)
  })
  window.addEventListener('keyup', (e) => delete keys[e.code])
  canvas.oncontextmenu = (e) => e.preventDefault()
  canvas.onmousedown = (e) => {
    if (game.paused) return
    if (game.chatting) {
      game.chat?.close(true)
      return
    }
    if (!locked() && !unsupported) {
      lock()
      return
    }
    if (
      (game.adventure && game.combat.slot !== 1) ||
      (game.canHubSpar?.() && game.combat.slot !== 1)
    ) {
      game.combat.pointer(e.button, true)
      return
    }
    if (game.creative && game.builder.slot > 1) {
      if (e.button === 0 || e.button === 2) game.edit(e.button === 2)
      return
    }
    if (e.button === 0) {
      game.punch?.()
      return
    }
    if (e.button === 2) {
      keys.rmb = true
      for (let k of ['KeyC', 'KeyA', 'KeyD'])
        if (keys[k]) {
          game.player.trick(k)
          break
        }
    }
  }
  window.addEventListener('mouseup', (e) => {
    if (e.button === 2) delete keys.rmb
    if (game.adventure && !game.paused) game.combat.pointer(e.button, false)
  })
  document.addEventListener('mousemove', (e) => {
    if (locked() && !game.paused) game.player.look(e.movementX, e.movementY)
  })
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (game.chatting) return
      e.preventDefault()
      if (game.adventure && !game.paused)
        game.select(1 + ((game.combat.slot - 1 + Math.sign(e.deltaY) + 6) % 6))
      else if (!game.paused && game.mode === 'Creative')
        game.select(1 + ((game.builder.slot - 1 + Math.sign(e.deltaY) + 11) % 11))
    },
    { passive: false },
  )
  return { lock, release, clear }
}
