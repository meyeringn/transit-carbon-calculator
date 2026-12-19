// DOM, events, the live gas price, and sharing. All math lives in core.js and
// every number lives in data.js. Nothing the rider types is stored, logged,
// or put in a URL.
(function () {
  'use strict';
  const { data, core } = window.TCC;
  const $ = id => document.getElementById(id);
  let last = null; // { values, result, agencyName }
  let livePrice = null; // this week's EIA price, restored after "Start over"

  // ── Drawings ── the symbols live at the top of index.html.
  const SVG = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attrs) => {
    const n = document.createElementNS(SVG, tag);
    Object.entries(attrs || {}).forEach(([k, v]) => n.setAttribute(k, v));
    return n;
  };
  function drawing(id, className) {
    const svg = svgEl('svg', { class: className, viewBox: '0 0 160 80', 'aria-hidden': 'true', focusable: 'false' });
    svg.append(svgEl('use', { href: `#${id}` }));
    return svg;
  }

  /** The ride you pick is the one on the hill. */
  function showRider(mode) {
    $('riderUse').setAttribute('href', `#v-${mode}`);
    const g = $('rider');
    g.classList.remove('arrive');
    void g.getBoundingClientRect();
    g.classList.add('arrive');
  }

  // The grove: a fixed list of planting spots on a hill, filled in order. The order comes
  // from an even-spacing sequence (R2), so a grove of any size spreads out, the same
  // commute always grows the same grove, and more years only add trees.
  const SPOTS = 200;
  const TREES = ['t-round', 't-fir', 't-tall', 't-bloom', 't-round', 't-fir', 't-tall', 't-round', 't-fir'];
  function plantingSpots(w, h) {
    const wide = w > 700;
    const spots = [];
    for (let turn = 0; turn < SPOTS; turn++) {
      const across = (0.5 + (turn + 1) * 0.7548776662) % 1;
      const depth = (0.5 + (turn + 1) * 0.5698402910) % 1; // 0 at the back, 1 at the front
      const size = (wide ? 66 : 46) * (0.6 + 0.55 * depth);
      const x = size / 2 + across * (w - size);
      const ground = h * (wide ? 0.47 : 0.32) - Math.sin((x / w) * Math.PI) * h * 0.115;
      spots.push({ x, y: ground + depth * (h * 0.97 - ground), size, turn, art: TREES[turn % TREES.length] });
    }
    return spots.sort((p, q) => p.y - q.y); // back row first, so nearer trees overlap
  }
  const hillPath = (w, h) => {
    const top = h * (w > 700 ? 0.46 : 0.3);
    return `M0 ${top}Q${w / 2} ${top - h * 0.24} ${w} ${top}V${h}H0z`;
  };
  let groveShape = '';
  function drawGrove(count) {
    const box = $('grove');
    const wide = window.innerWidth >= 700;
    const [w, h] = wide ? [1440, 420] : [420, 440];
    if (groveShape !== `${w}`) {
      groveShape = `${w}`;
      const svg = svgEl('svg', { viewBox: `0 0 ${w} ${h}`, focusable: 'false' });
      svg.append(svgEl('path', { d: hillPath(w, h), fill: '#8ccf4d' }));
      plantingSpots(w, h).forEach(p => {
        const tree = svgEl('use', { href: `#${p.art}`, x: p.x - p.size / 2, y: p.y - p.size * 1.5, width: p.size, height: p.size * 1.5, class: 'tree' });
        tree.dataset.turn = p.turn;
        svg.append(tree);
      });
      box.replaceChildren(svg);
    }
    box.querySelectorAll('.tree').forEach(t => t.classList.toggle('grown', Number(t.dataset.turn) < count));
  }

  // ── Build the form from data.js ──
  function buildModes() {
    const wrap = $('modeChoices');
    Object.entries(data.modes).forEach(([key, m], i) => {
      const label = document.createElement('label');
      label.className = 'choice';
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = 'mode';
      input.value = key;
      if (i === 0) input.checked = input.defaultChecked = true; // defaultChecked survives form.reset()
      input.addEventListener('change', () => showRider(key));
      const text = document.createElement('span');
      const name = document.createElement('span');
      name.className = 'choice-text';
      name.textContent = m.label;
      const hint = document.createElement('span');
      hint.className = 'choice-hint';
      hint.textContent = m.hint;
      text.append(name, hint);
      label.append(drawing(`v-${key}`, 'choice-art'), input, text);
      wrap.append(label);
    });
  }

  function buildAgencies() {
    const select = $('agency');
    const groups = {};
    data.agencies.forEach(a => {
      if (!groups[a.group]) {
        groups[a.group] = document.createElement('optgroup');
        groups[a.group].label = a.group === 'Other' ? 'Other' : `${a.group} Pennsylvania`;
        select.append(groups[a.group]);
      }
      const opt = document.createElement('option');
      opt.value = a.id;
      opt.textContent = a.id === 'other_pa' || a.id === 'outside' ? a.name : `${a.name}: ${a.area.split('. ')[0]}`;
      groups[a.group].append(opt);
    });
  }

  function applyDefaults() {
    const mpg = $('mpg'), gas = $('gasPrice');
    mpg.value = mpg.defaultValue = String(data.defaultMpg);
    gas.value = gas.defaultValue = data.defaultGasPrice.toFixed(2);
    $('mpg-hint').textContent = `EPA average: ${data.defaultMpg}`;
  }

  function buildMethod() {
    const lbsPerGallon = data.gasoline.gramsCO2PerGallon / 1000 * data.lbsPerKg;
    document.querySelectorAll('[data-fact]').forEach(el => {
      const f = el.dataset.fact;
      if (f === 'weeksPerYear') el.textContent = data.weeksPerYear;
      if (f === 'gasolineLbs') el.textContent = lbsPerGallon.toFixed(2);
      if (f === 'verified') el.textContent = data.verified;
    });
    const body = $('factorRows');
    const addRow = (cells, sourceKeys) => {
      const tr = document.createElement('tr');
      cells.forEach((c, i) => {
        const td = document.createElement(i === 0 ? 'th' : 'td');
        if (i === 0) td.scope = 'row';
        if (i === 1 || i === 2) td.className = 'num';
        td.textContent = c;
        tr.append(td);
      });
      const td = document.createElement('td');
      const keys = [].concat(sourceKeys || []);
      keys.forEach((k, i) => {
        if (i) td.append(document.createTextNode('; '));
        const a = document.createElement('a');
        a.href = data.sources[k].url;
        a.textContent = data.sources[k].name;
        td.append(a);
      });
      if (!keys.length) td.textContent = 'No tailpipe';
      tr.append(td);
      body.append(tr);
    };
    Object.values(data.modes).forEach(m => {
      addRow([m.label, String(m.kgCO2ePerPassengerMile), (m.kgCO2ePerPassengerMile * data.lbsPerKg).toFixed(3)], m.source);
    });
    const car = core.carLbsPerMile(data.defaultMpg, data);
    addRow([`Car at ${data.defaultMpg} mpg (you can change mpg)`, (car / data.lbsPerKg).toFixed(3), car.toFixed(3)], [data.gasoline.source, data.defaultMpgSource]);
    document.querySelector('[data-version]').textContent = data.version;
  }

  // ── Live gas price (EIA). Fails quietly to an editable default. ──
  async function loadGasPrice() {
    const hint = $('gasPrice-hint');
    const input = $('gasPrice');
    const fallback = () => { hint.textContent = `Couldn't load this week's price, so we used $${data.defaultGasPrice.toFixed(2)}. Change it to match your pump.`; };
    if (!('fetch' in window) || !('AbortController' in window)) return fallback();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), data.gasPriceApi.timeoutMs);
    try {
      const res = await fetch(data.gasPriceApi.url, { signal: ctrl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
      const row = (await res.json())?.response?.data?.[0];
      const price = Number(row?.value);
      if (!res.ok || !Number.isFinite(price) || price <= 0 || price > 20) throw new Error('no price');
      // Only overwrite if the rider hasn't typed their own price yet.
      livePrice = price.toFixed(2);
      if (input.value === data.defaultGasPrice.toFixed(2)) input.value = livePrice;
      const when = row.period ? new Date(row.period + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'this week';
      hint.textContent = `${data.gasPriceApi.region} average for the week of ${when}: $${price.toFixed(2)} (EIA).`;
    } catch (e) {
      fallback();
    } finally {
      clearTimeout(timer);
    }
  }

  // ── Validation UI ──
  const FIELDS = ['mode', 'oneWayMiles', 'daysPerWeek', 'mpg', 'gasPrice'];
  function clearErrors() {
    FIELDS.forEach(f => {
      const err = $(`${f}-error`);
      if (err) { err.hidden = true; err.textContent = ''; }
      const el = $(f);
      if (el && el.tagName === 'INPUT') el.removeAttribute('aria-invalid');
    });
    $('errorSummary').hidden = true;
    $('errorList').textContent = '';
  }
  function showErrors(errors) {
    const list = $('errorList');
    errors.forEach(({ field, message }) => {
      const err = $(`${field}-error`);
      if (err) { err.textContent = message; err.hidden = false; }
      const el = $(field);
      if (el && el.tagName === 'INPUT') el.setAttribute('aria-invalid', 'true');
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = `#${field === 'mode' ? 'modeChoices' : field}`;
      a.textContent = message;
      a.addEventListener('click', ev => {
        ev.preventDefault();
        (field === 'mode' ? document.querySelector('input[name=mode]') : $(field)).focus();
      });
      li.append(a);
      list.append(li);
    });
    const summary = $('errorSummary');
    summary.hidden = false;
    summary.focus();
  }

  function readForm() {
    return {
      mode: (document.querySelector('input[name=mode]:checked') || {}).value,
      oneWayMiles: $('oneWayMiles').value.trim().replace(/,/g, ''),
      daysPerWeek: $('daysPerWeek').value.trim(),
      mpg: $('mpg').value.trim(),
      gasPrice: $('gasPrice').value.trim().replace(/^\$/, ''),
      years: $('years').value,
    };
  }

  // ── Render ──
  function render(result, agencyName) {
    const periods = { week: result.week, month: result.month, annual: result.annual, span: result.span };
    document.querySelectorAll('.stop-value').forEach(el => {
      const p = periods[el.dataset.period];
      const parts = core.savedParts(p.savedLbs);
      el.textContent = parts.value;
      const small = document.createElement('small');
      small.textContent = parts.unit;
      el.append(small);
    });
    $('spanLabel').textContent = `${result.years} ${result.years === 1 ? 'year' : 'years'}`;
    $('headline').textContent = core.headline(result, data);
    const per = core.groveScale(result, SPOTS);
    $('groveCaption').textContent = core.groveCaption(result, per);
    drawGrove(core.groveTrees(result.span.treeSeedlings, per));

    const line = $('agencyLine');
    line.hidden = !agencyName;
    line.textContent = agencyName ? `Riding ${agencyName}` : '';

    const a = result.annual;
    $('statMiles').textContent = core.number(a.miles);
    $('statGallons').textContent = core.number(a.gallons);
    $('statDollars').textContent = core.money(a.dollars);
    $('statTrees').textContent = core.number(a.treeSeedlings);
    $('equiv').textContent = a.savedLbs > 0
      ? `Put another way: the CO₂ you avoid each year equals charging a smartphone about ${core.number(a.phoneCharges)} times, or what ${core.number(a.treeSeedlings)} city tree seedlings take up in 10 years of growing (EPA equivalencies).`
      : '';

    const max = Math.max(a.carLbs, a.rideLbs, 1);
    $('barRide').style.width = `${Math.max((a.rideLbs / max) * 100, a.rideLbs > 0 ? 1 : 0)}%`;
    $('barCar').style.width = `${(a.carLbs / max) * 100}%`;
    $('barRideValue').textContent = core.lbs(a.rideLbs);
    $('barCarValue').textContent = core.lbs(a.carLbs);
  }

  function onSubmit(ev) {
    ev.preventDefault();
    clearErrors();
    const check = core.validate(readForm(), data);
    if (!check.ok) return showErrors(check.errors);
    const agency = data.agencies.find(x => x.id === $('agency').value);
    const rides = check.values.mode !== 'bike' && check.values.mode !== 'walk'; // you don't walk "on SEPTA"
    const agencyName = rides && agency && agency.id !== 'other_pa' && agency.id !== 'outside' ? agency.name : '';
    const result = core.calculate(check.values, data);
    last = { values: check.values, result, agencyName };
    render(result, agencyName);
    $('shareStatus').textContent = '';
    $('postFallback').hidden = true;
    const results = $('results');
    results.hidden = false;
    $('details').hidden = false;
    results.classList.remove('is-new');
    void results.offsetWidth; // restart the line animation
    results.classList.add('is-new');
    const title = $('resultsTitle');
    preview();
    title.focus({ preventScroll: true });
    title.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }

  function onYears() {
    const y = Number($('years').value);
    $('yearsOut').textContent = y;
    $('years').setAttribute('aria-valuetext', `${y} ${y === 1 ? 'year' : 'years'}`);
    if (!last) return;
    last.values.years = y;
    last.result = core.calculate(last.values, data);
    render(last.result, last.agencyName);
    preview();
  }

  // ── Sharing ──
  function say(msg) {
    const el = $('shareStatus');
    el.textContent = '';
    setTimeout(() => { el.textContent = msg; }, 50); // re-announce even if the text repeats
  }

  async function copyPost() {
    if (!last) return;
    const text = core.sharePost(last.result, data, last.agencyName);
    try {
      await navigator.clipboard.writeText(text);
      say('Post copied. Paste it into LinkedIn, Instagram, or wherever you post.');
      $('postFallback').hidden = true;
    } catch (e) {
      const box = $('postText');
      box.value = text;
      $('postFallback').hidden = false;
      box.focus();
      box.select();
      say("Your browser blocked copying, so the post is in the box below. It's already selected.");
    }
  }

  /** The packet's picture, built from the same drawings as the page. */
  function packetArt(result, count, w, h) {
    const symbol = (id, x, y, width, height) => {
      const sym = $(id);
      return `<svg x="${x}" y="${y}" width="${width}" height="${height}" viewBox="${sym.getAttribute('viewBox')}">${sym.innerHTML}</svg>`;
    };
    const road = h - 132;
    const trees = plantingSpots(w, road + 40).filter(p => p.turn < count)
      .map(p => symbol(p.art, p.x - p.size / 2, p.y - p.size * 1.5, p.size, p.size * 1.5)).join('');
    const art = `<svg xmlns="${SVG}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`
      + `<path fill="#c9e77c" d="${hillPath(w, road + 60)}"/>${trees}`
      + `<path fill="#8ccf4d" d="M0 ${road + 20}Q${w / 2} ${road - 20} ${w} ${road + 20}V${h}H0z"/>`
      + `<path fill="none" stroke="#0f3d2a" stroke-width="8" d="M0 ${h - 34}H${w}"/>`
      + symbol(`v-${result.mode}`, w / 2 - 150, h - 34 - 148, 300, 150) + '</svg>';
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(art)}`;
    return img.decode().then(() => img);
  }

  async function drawCard() {
    const { result, agencyName } = last;
    const c = $('cardCanvas');
    const g = c.getContext('2d');
    const W = c.width, H = c.height;
    const a = result.annual;
    const css = getComputedStyle(document.documentElement);
    const color = name => css.getPropertyValue(`--${name}`).trim();
    const ink = color('ink'), yellow = color('yellow');
    const sign = s => `400 ${s}px Shrikhand, 'Cooper Black', Georgia, serif`;
    const body = (s, w = 400) => `${w} ${s}px 'Atkinson Hyperlegible Next', 'Segoe UI', sans-serif`;
    // One year of seedlings, to match the numbers printed on the packet.
    const per = core.groveScale(result, SPOTS, 1);
    const art = await packetArt(result, core.groveTrees(a.treeSeedlings, per), W - 120, 560);

    // Paper packet with pinked edges, like the ones on the rack at the hardware store.
    g.fillStyle = ink; g.fillRect(0, 0, W, H);
    g.fillStyle = yellow; g.beginPath(); g.moveTo(30, 48);
    const teeth = 34, step = (W - 60) / teeth;
    for (let i = 0; i < teeth; i++) { g.lineTo(30 + (i + 0.5) * step, 24); g.lineTo(30 + (i + 1) * step, 48); }
    g.lineTo(W - 30, H - 48);
    for (let i = teeth; i > 0; i--) { g.lineTo(30 + (i - 0.5) * step, H - 24); g.lineTo(30 + (i - 1) * step, H - 48); }
    g.closePath(); g.fill();

    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = ink;
    const fit = (text, size, font, max) => { let s = size; do { g.font = font(s); s -= 2; } while (g.measureText(text).width > max && s > 20); };
    const top = core.savedParts(a.savedLbs);
    g.font = body(34, 700); g.fillText('Transit Carbon Calculator', W / 2, 112);
    fit(`${top.value} lbs`, 190, sign, W - 160); g.fillText(`${top.value} lbs`, W / 2, 285);
    g.font = body(42, 700);
    g.fillText(a.savedLbs >= 0 ? 'of CO₂ kept out of the air each year' : 'more CO₂ a year than this efficient car', W / 2, 350);
    const how = `by ${core.going(result.mode)}${agencyName ? ` on ${agencyName}` : ''}`;
    fit(how, 36, s => body(s), W - 160); g.fillText(how, W / 2, 400);

    // The picture, in a round-topped window.
    const x = 60, y = 430, w = W - 120, h = 560;
    g.save(); g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + 150); g.quadraticCurveTo(W / 2, y - 60, x + w, y + 150); g.lineTo(x + w, y + h); g.closePath();
    g.fillStyle = color('sun'); g.fill(); g.clip(); g.drawImage(art, x, y, w, h); g.restore();

    g.fillStyle = ink; g.fillRect(60, y + h, w, 8);
    const facts = [[core.number(a.miles), 'car miles skipped'], [core.money(a.dollars), 'gas money kept']];
    if (a.treeSeedlings > 0) facts.push([core.number(a.treeSeedlings), 'tree seedlings, grown 10 years']);
    facts.forEach(([n, what], i) => {
      const cx = 60 + (w / facts.length) * (i + 0.5);
      fit(n, 74, sign, w / facts.length - 40); g.fillText(n, cx, 1090);
      fit(what, 28, s => body(s, 700), w / facts.length - 20); g.fillText(what, cx, 1134);
    });
    const note = `One year of this commute, EPA emission factors.${per > 1 ? ` Each tree drawn is ${core.number(per)} seedlings.` : ''} Find your number:`;
    fit(note, 28, s => body(s), W - 130); g.fillText(note, W / 2, 1212);
    g.font = body(32, 700); g.fillText('meyeringn.github.io/transit-carbon-calculator', W / 2, 1258);
    g.textAlign = 'start';
    c.setAttribute('aria-label', core.imageAltText(result, data, agencyName));
  }

  const cardFonts = () => (document.fonts && document.fonts.load
    ? Promise.all([document.fonts.load('400 40px Shrikhand'), document.fonts.load("700 40px 'Atkinson Hyperlegible Next'")]) : Promise.resolve());

  /** Show the packet beside the share buttons. If the picture can't be drawn, hide it; the buttons still work. */
  let previewTimer;
  function preview() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(async () => {
      if (!last) return;
      try { await cardFonts(); await drawCard(); $('cardCanvas').hidden = false; } catch (e) { $('cardCanvas').hidden = true; }
    }, 120);
  }

  async function downloadCard() {
    if (!last) return;
    try {
      await cardFonts();
      await drawCard();
      const link = document.createElement('a');
      link.download = 'my-transit-carbon-savings.png';
      link.href = $('cardCanvas').toDataURL('image/png');
      document.body.append(link);
      link.click();
      link.remove();
      say(`Image downloaded. Alt text you can paste with it: ${core.imageAltText(last.result, data, last.agencyName)}`);
    } catch (e) {
      say("Couldn't make the image in this browser. A screenshot of your results works too.");
    }
  }

  function startOver() {
    last = null;
    $('calc').reset();
    if (livePrice) $('gasPrice').value = livePrice;
    $('years').value = 10;
    showRider(document.querySelector('input[name=mode]:checked').value);
    onYears();
    clearErrors();
    $('results').hidden = true;
    $('details').hidden = true;
    $('shareStatus').textContent = '';
    $('postFallback').hidden = true;
    document.querySelector('input[name=mode]').focus();
  }

  // ── Wire up ──
  applyDefaults();
  buildModes();
  buildAgencies();
  buildMethod();
  loadGasPrice();
  addEventListener('resize', () => { if (last) drawGrove(core.groveTrees(last.result.span.treeSeedlings, core.groveScale(last.result, SPOTS))); });
  $('calc').addEventListener('submit', onSubmit);
  $('years').addEventListener('input', onYears);
  $('copyPost').addEventListener('click', copyPost);
  $('downloadCard').addEventListener('click', downloadCard);
  $('startOver').addEventListener('click', startOver);
})();
