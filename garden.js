// The page keeps the visitor's own season and hour, worked out here from the time zone, as the app does. Nothing is sent or saved.
const Garden = (() => {
  const root = document.documentElement, TAU = 2 * Math.PI, rad = d => d * TAU / 360
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), tall = matchMedia('(max-aspect-ratio: 4/5)'), small = matchMedia('(max-width: 640px)')

  /** Where the time zone's main city is; an unknown zone counts as a temperate north, like in the app. */
  function place() {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''
    const name = OLD_NAMES.split('|').map(p => p.split('>')).find(p => p[0] === zone)?.[1] ?? zone
    const row = PLACES.split('|').find(p => p.startsWith(name + ' '))?.split(' ')
    return row ? { lat: +row[1], lon: +row[2] } : { lat: 30, lon: -new Date().getTimezoneOffset() / 4 }
  }
  /** Sunrise and sunset in clock hours; a sun that stays up or down all day gives the whole day or none of it. */
  function sun({ lat, lon }, now) {
    const n = Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(now.getFullYear(), 0, 0)) / 864e5)
    const b = TAU * (n - 81) / 365, late = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b)
    const tilt = rad(-23.44) * Math.cos(TAU * (n + 10) / 365), noon = 12 - lon / 15 - now.getTimezoneOffset() / 60 - late / 60
    const c = (Math.sin(rad(-0.833)) - Math.sin(rad(lat)) * Math.sin(tilt)) / (Math.cos(rad(lat)) * Math.cos(tilt))
    const half = c >= 1 ? 0 : c <= -1 ? 12 : Math.acos(c) / TAU * 24
    return { rise: noon - half, set: noon + half, turns: c < 1 && c > -1, day: n }
  }
  /** The app's garden hour: real sunrise lands on 6:00 and real sunset on 19:36. */
  const gardenHour = (h, rise, set) => set - rise < 0.01 ? h / 24 * 4.7 : h <= rise ? (rise <= 0 ? 6 : h / rise * 6) : h >= set ? (set >= 24 ? 19.6 : 19.6 + (h - set) / (24 - set) * 4.4) : 6 + (h - rise) / (set - rise) * 13.6
  function here(now = new Date()) {
    const at = place(), s = sun(at, now), t = now.getHours() + now.getMinutes() / 60, m = now.getMonth()
    const g = gardenHour(t, Math.max(0, s.rise), Math.min(24, s.set))
    const hour = g < 5.4 ? 'night' : g < 7.75 ? 'dawn' : g < 17.15 ? 'day' : g < 18.95 ? 'evening' : g < 20.45 ? 'dusk' : 'night'
    const tropics = Math.abs(at.lat) < 23.5, quarter = Math.floor(((m + 10 + (at.lat < 0 ? 6 : 0)) % 12) / 3)
    return { season: tropics ? (s.day >= 160 && s.day < 300 ? 'rainy' : 'dry') : ['spring', 'summer', 'autumn', 'winter'][quarter], hour, tropics, sun: s }
  }

  const today = here(), picked = { season: 'auto', hour: 'auto' }
  const season = () => picked.season === 'auto' ? today.season : picked.season
  const hour = () => picked.hour === 'auto' ? today.hour : picked.hour

  /** The file a .scene shows now, from its data-scene. */
  function file(kind) {
    if (kind === 'top') return `img/meadow${tall.matches ? '-tall' : ''}-${season()}-${hour()}.webp`
    if (kind === 'band') return `img/meadow-${season()}-${hour()}.webp`
    if (kind === 'day') return `img/day${small.matches ? '-small' : ''}-${season()}.webp`
    return `img/${kind}-${season()}.webp`
  }
  function show(box) {
    const src = file(box.dataset.scene), old = box.querySelector('img:last-of-type')
    if (old?.getAttribute('src') === src) return
    if (old && old.loading === 'lazy' && !old.complete) { old.src = src; return }      // not on screen yet: nothing to fade from
    const img = new Image(); img.alt = old?.alt ?? ''; img.className = old ? 'new' : ''
    img.setAttribute('src', src); box.append(img)
    if (!old) return
    img.style.visibility = 'hidden'
    img.decode().catch(() => {}).then(() => {
      if (img !== box.querySelector('img:last-of-type')) return img.remove()           // another choice was made meanwhile
      img.style.visibility = ''
      setTimeout(() => { for (const i of [...box.querySelectorAll('img')]) if (i !== img && i.compareDocumentPosition(img) & Node.DOCUMENT_POSITION_FOLLOWING) i.remove() }, calm.matches ? 0 : 1500)
    })
  }

  const clock = h => { const d = new Date(); d.setHours(0, Math.round(h * 60), 0, 0); return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) }
  const AT = { dawn: ['dawn', 'at dawn'], day: ['day', 'by day'], evening: ['evening', 'in the evening'], dusk: ['dusk', 'at dusk'], night: ['night', 'at night'] }
  function sentence() {
    const s = today.sun, name = { bloom: 'In bloom', rainy: 'Rainy season', dry: 'Dry season' }[season()] ?? season()[0].toUpperCase() + season().slice(1)
    if (picked.season !== 'auto' || picked.hour !== 'auto') return `${name}, ${AT[hour()][1]}. Auto goes back to the garden as it is where you are.`
    const times = s.turns ? ` The sun rises around ${clock(s.rise)} and sets around ${clock(s.set)}.` : ''
    return (today.tropics ? `It is the ${season()} season where you are, and ${AT[hour()][0]}.` : `It is ${season() === 'autumn' ? 'an' : 'a'} ${season()} ${AT[hour()][0]} where you are.`) + times
  }
  // who is about in a season, as the app has it: birds all year, never a butterfly in winter
  function visitors() {
    const list = document.querySelector('.guide'); if (!list) return
    let n = 0
    for (const li of list.children) { const about = !li.dataset.in || li.dataset.in.includes(season()); li.classList.toggle('away', !about); n += about }
    document.querySelector('.about').textContent = n === 24 ? `${WHEN[season()] ?? 'In ' + season()}, all 24 kinds are about.` : `${WHEN[season()] ?? 'In ' + season()}, ${n} of the 24 kinds are about. The faded ones come in other seasons.`
  }
  // the first ten weeks of a garden, by the app's rules: a plant a week until there are five, then one every two weeks in place of the oldest
  const KINDS = ['gazania', 'periwinkle', 'wood sorrel', 'fern'], PLAN = [[0, 0], [7, 1], [14, 3], [21, 2], [28, 0], [42, 2], [56, 0], [70, 1]], SPOTS = [0, 3, 1, 4, 2]
  const stage = age => age >= 13 ? 3 : age >= 8 ? 2 : age >= 3 ? 1 : 0
  const count = n => ['none', 'one', 'two', 'three', 'four', 'five'][n]
  function weeks() {
    const box = document.querySelector('.weeks'), range = box.querySelector('input'), day = +range.value, spots = box.querySelectorAll('.plant'), now = []
    PLAN.forEach(([from, kind], i) => { if (from <= day) now[SPOTS[i % 5]] = { kind, stage: stage(day - from), fresh: day - from < 3, i } })
    spots.forEach((el, i) => { el.classList.toggle('none', !now[i]); if (now[i]) { el.style.setProperty('--k', now[i].kind); el.style.setProperty('--s', now[i].stage) } })
    const all = now.filter(Boolean), open = all.filter(p => p.stage === 3 && p.kind !== 3).length, fresh = all.find(p => p.fresh)
    const news = !fresh ? '' : fresh.i < 5 ? ` A ${KINDS[fresh.kind]} has just sprouted.` : ` A ${KINDS[fresh.kind]} has just taken the oldest plant’s place.`
    const text = `Day ${day || 1}: ${count(all.length)} ${all.length === 1 ? 'plant' : 'plants'}, ${count(open)} in flower.${news}`
    box.querySelector('output').textContent = text; range.setAttribute('aria-valuetext', text)
  }

  const WHEN = { bloom: 'With the garden in bloom', rainy: 'In the rainy season', dry: 'In the dry season' }
  const PERCH = { bloom: [5, 1], spring: [0, 2], summer: [4, 3], autumn: [5, 4], winter: [2, 1], rainy: [1, 3], dry: [6, 2] }       // sparrow, blue tit, hoopoe, goldfinch, robin, myna, bulbul

  function update() {
    root.dataset.season = season(); root.dataset.hour = hour()
    for (const b of document.querySelectorAll('.scene')) show(b)
    const now = document.querySelector('.now'), perch = document.querySelector('.perch')
    if (now) now.textContent = sentence()
    if (perch) { perch.style.setProperty('--c', PERCH[season()][0]); perch.style.setProperty('--r', PERCH[season()][1]) }
    visitors(); air.change()
  }

  // ---- what the season sends through the air: petals, leaves, snow or rain; fireflies on summer nights
  const air = (() => {
    let cv, cx, kind = null, bits = [], raf = 0, seen = true, last = 0
    const COLOURS = { spring: ['#fbdde6', '#f5c1d1', '#eba6bf'], autumn: ['#d8782a', '#c0472f', '#e0a03c', '#a8551f'], winter: ['#ffffff'], rainy: ['#e0f0ff'], fireflies: ['#ffe98a'] }
    const COUNT = { spring: 26, autumn: 22, winter: 90, rainy: 130, fireflies: 22 }
    const what = () => ({ bloom: 1, summer: 1 })[season()] ? (hour() === 'night' || hour() === 'dusk' ? 'fireflies' : null) : season() === 'dry' || season() === 'rainy' && picked.season === 'auto' ? null : season()      // on Auto the app's rainy season is green, without falling rain
    const size = () => { const d = Math.min(devicePixelRatio || 1, 2); cv.width = cv.clientWidth * d; cv.height = cv.clientHeight * d; cx.setTransform(d, 0, 0, d, 0, 0) }
    const bit = () => ({ x: Math.random(), y: Math.random(), s: Math.random(), p: Math.random() * TAU, c: Math.floor(Math.random() * 4) })
    function change() {
      if (!cv) return
      const k = calm.matches ? null : what()
      if (k !== kind) { kind = k; bits = k ? Array.from({ length: Math.round(COUNT[k] * Math.min(1, 0.45 + cv.clientWidth / 2200)) }, bit) : [] }
      run()
    }
    function run() { cancelAnimationFrame(raf); if (kind && seen && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame) } else if (cx) cx.clearRect(0, 0, cv.clientWidth, cv.clientHeight) }
    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000), t = now / 1000, w = cv.clientWidth, h = cv.clientHeight, dim = { dusk: 0.75, night: 0.5 }[hour()] ?? 1
      last = now; cx.clearRect(0, 0, w, h)
      for (const b of bits) {
        const col = COLOURS[kind][b.c % COLOURS[kind].length]; cx.fillStyle = col
        if (kind === 'fireflies') {
          const x = (b.x + 0.03 * Math.sin(t * 0.23 + b.p)) * w, y = (0.56 + 0.4 * b.y + 0.025 * Math.sin(t * 0.37 + b.p * 3)) * h, a = Math.max(0, Math.sin(t * (0.5 + b.s * 0.5) + b.p))
          cx.globalAlpha = a * 0.22; cx.beginPath(); cx.arc(x, y, 9, 0, TAU); cx.fill(); cx.globalAlpha = a; cx.beginPath(); cx.arc(x, y, 1.8, 0, TAU); cx.fill(); continue
        }
        if (kind === 'rainy') {
          b.y += dt * (0.9 + 0.5 * b.s); if (b.y > 1.05) { b.y = -0.05; b.x = Math.random() }
          cx.globalAlpha = dim * (0.25 + 0.3 * b.s); cx.fillRect(b.x * w, b.y * h, 1.2, 12 + 12 * b.s); continue
        }
        const snow = kind === 'winter'
        b.y += dt * (snow ? 0.03 + 0.045 * b.s : 0.028 + 0.03 * b.s); if (b.y > 1.03) { b.y = -0.03; b.x = Math.random() }
        const x = (b.x + (snow ? 0.012 : 0.03) * Math.sin(t * (snow ? 0.5 : 0.7) + b.p)) * w, y = b.y * h
        cx.globalAlpha = dim * (snow ? 0.9 : 0.95)
        if (snow) { cx.beginPath(); cx.arc(x, y, 1 + 2.4 * b.s * b.s, 0, TAU); cx.fill(); continue }
        const r = kind === 'autumn' ? 5 + 4 * b.s : 3.5 + 2.5 * b.s
        cx.save(); cx.translate(x, y); cx.rotate(b.p + t * (0.5 + 0.4 * Math.sin(b.p * 5))); cx.scale(1, 0.35 + 0.65 * Math.abs(Math.sin(t * 0.9 + b.p * 2)))
        cx.beginPath(); cx.moveTo(-r, 0); cx.quadraticCurveTo(0, -r * 0.9, r, 0); cx.quadraticCurveTo(0, r * 0.9, -r, 0); cx.fill(); cx.restore()
      }
      cx.globalAlpha = 1; raf = requestAnimationFrame(frame)
    }
    function start(el) {
      cv = el; cx = el.getContext('2d'); size(); addEventListener('resize', size)
      new IntersectionObserver(e => { seen = e[0].isIntersecting; run() }).observe(el)
      document.addEventListener('visibilitychange', run); calm.addEventListener('change', change)
    }
    return { start, change }
  })()

  root.dataset.season = season(); root.dataset.hour = hour()      // before the first paint, so only the right pictures are fetched
  addEventListener('DOMContentLoaded', () => {
    const cv = document.querySelector('.hero canvas'); if (cv) air.start(cv)
    const picker = document.querySelector('.picker')
    if (picker) { picker.hidden = false; picker.reset(); picker.addEventListener('change', e => { picked[e.target.name] = e.target.value; update() }) }
    const box = document.querySelector('.weeks')
    if (box) { box.hidden = false; box.querySelector('input').addEventListener('input', weeks); weeks() }
    for (const m of [tall, small]) m.addEventListener('change', update)
    update()
  })
  return { show }
})()
