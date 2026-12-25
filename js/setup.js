/* ═══════════════════════════════════════════════════════════
   SIMULATEUR TRAIN — CONFIGURATION DU SERVICE
   Voyage → engin moteur → composition → itinéraire → départ
   ═══════════════════════════════════════════════════════════ */
'use strict';

TS.Setup = (function () {
  const $ = s => document.querySelector(s);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ACC = '#ffb53a'; // couleur d'accent du jeu (tableau de gare)

  /* ══════════ Palettes et hall d'accueil ══════════ */
  // une cellule = texte cadré sur n caractères ; chaque palette a son délai de retournement
  function flapCell(text, n, cls, base) {
    const c = el('div', 'b-cell ' + (cls || ''));
    [...String(text).toUpperCase().slice(0, n).padEnd(n, ' ')].forEach((ch, k) => {
      const f = el('span', 'fl', ch === ' ' ? '&nbsp;' : esc(ch));
      f.style.setProperty('--i', base + k);
      c.append(f);
    });
    return c;
  }
  // hall d'accueil : fond sombre dégradé, verrière au trait fin (le tableau et l'horloge portent l'écran)
  const HALL_SVG = '<svg class="hall-scene" viewBox="0 0 1600 600" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="hWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a0f14"/><stop offset="1" stop-color="#161e27"/></linearGradient></defs><rect width="1600" height="600" fill="url(#hWall)"/><path d="M0 200Q800 20 1600 200" fill="none" stroke="#2c3744" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>';
  // horloge à aiguilles (heure locale)
  function clockEl() {
    let t = '';
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6, r1 = i % 3 ? 44 : 38;
      t += `<line class="tk" x1="${(Math.sin(a) * r1).toFixed(1)}" y1="${(-Math.cos(a) * r1).toFixed(1)}" x2="${(Math.sin(a) * 52).toFixed(1)}" y2="${(-Math.cos(a) * 52).toFixed(1)}"/>`;
    }
    return el('div', 'hall-clock', `<svg viewBox="-60 -60 120 120" aria-hidden="true"><circle class="cf" r="56"/>${t}<g id="suHour"><line class="hd" x1="0" y1="8" x2="0" y2="-28"/></g><g id="suMin"><line class="mn" x1="0" y1="10" x2="0" y2="-44"/></g><circle class="pv" r="4"/></svg><span id="suClock">--:--</span>`);
  }
  function setClock() {
    const d = new Date(), h = d.getHours(), m = d.getMinutes();
    const hh = document.getElementById('suHour'), mm = document.getElementById('suMin'), dg = document.getElementById('suClock');
    if (hh) hh.setAttribute('transform', `rotate(${((h % 12) + m / 60) * 30})`);
    if (mm) mm.setAttribute('transform', `rotate(${m * 6})`);
    if (dg) dg.textContent = String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  }

  let titre = true; // écran titre avant le choix du service
  const st = {
    step: 0, cat: null, loco: null, locoLiv: null, wagon: null, wagonLiv: null, count: 8, cars: [],
    from: null, to: null, corridor: [], stops: {}, hour: 8, help: true, pickMode: 'from', sel: 0,
  };
  try { const sv = JSON.parse(localStorage.getItem('train:setup') || 'null'); if (sv) Object.assign(st, sv, { step: 0, sel: 0 }); } catch (e) { }
  function save() { try { localStorage.setItem('train:setup', JSON.stringify({ cat: st.cat, loco: st.loco, locoLiv: st.locoLiv, wagon: st.wagon, wagonLiv: st.wagonLiv, count: st.count, cars: st.cars, from: st.from, to: st.to, stops: st.stops, hour: st.hour, help: st.help })); } catch (e) { } }

  /* ══════════ Composition ══════════ */
  TS.buildConsist = function (c) {
    const L = TS.LOCO[c.loco];
    const W = TS.WAGONS[c.wagon];
    const v = [];
    const lliv = c.locoLiv || L.liv[0].slice(1);
    v.push({ kind: 'loco', model: L.model, len: L.len, mass: L.mass, liv: lliv, head: true, trac: L.trac });
    const wliv = W.fixed ? lliv : (c.wagonLiv || W.liv[0].slice(1));
    for (let i = 0; i < c.count; i++) {
      const opt = c.cars[i] !== undefined ? c.cars[i] : W.def;
      let m = Array.isArray(W.m) ? W.m[opt === 1 ? 1 : 0] : W.m + (W.seats || 0) * 0.075 * 0.7;
      v.push({ kind: 'car', model: W.model, len: W.len, mass: m, liv: wliv, opt, optName: W.opts[opt], idx: i });
    }
    if (L.kind !== 'loco') v.push({ kind: 'loco', model: L.model, len: L.len, mass: L.mass, liv: lliv, rear: true, trac: L.trac });
    let len = 0, mass = 0;
    v.forEach((x, i) => { x.off = len; len += x.len + (i < v.length - 1 ? 0.8 : 0); mass += x.mass; });
    const loaded = W.cat === 'fret' ? v.filter(x => x.kind === 'car' && x.opt === 1).length / Math.max(1, c.count) : 0;
    const vmax = Math.min(L.vmax, W.vmax, W.cat === 'fret' && loaded > 0.5 ? 100 : 999);
    const adh = L.kind === 'tgv' ? L.mass * 2 : L.kind === 'emu' ? mass * 0.5 : L.mass;
    const decel = L.kind === 'tgv' ? 1.05 : L.kind === 'emu' ? 1.0 : W.cat === 'pax' ? 0.92 : 0.5 + 0.18 * (1 - loaded);
    const brakedPct = W.cat === 'pax' ? (L.kind === 'tgv' ? 180 : 150) : Math.round(70 + 45 * (1 - loaded));
    const seats = W.cat === 'pax' ? v.filter(x => x.kind === 'car').length * (W.seats || 0) : 0;
    return { vehicles: v, len, mass, vmax, adh, decel, brakedPct, seats, loaded };
  };

  /* ══════════ Dessin latéral d'un véhicule (aperçu) ══════════ */
  function drawSide(ctx, x, y, s, veh, sel) {
    const w = veh.len * s, h = 3.9 * s;
    ctx.save();
    ctx.translate(x, y);
    if (veh.rear) { ctx.translate(w, 0); ctx.scale(-1, 1); }
    ctx.lineWidth = Math.max(1, s * 0.08); ctx.lineJoin = 'round';
    ctx.strokeStyle = sel ? ACC : '#8a94a1';
    ctx.beginPath();
    if (veh.kind === 'loco') { ctx.moveTo(0, h); ctx.lineTo(0, h * 0.14); ctx.lineTo(w * 0.84, h * 0.14); ctx.quadraticCurveTo(w, h * 0.2, w, h * 0.55); ctx.lineTo(w, h); }
    else if (ctx.roundRect) ctx.roundRect(0, h * 0.1, w, h * 0.9, s * 0.6);
    else ctx.rect(0, h * 0.1, w, h * 0.9);
    ctx.stroke();
    if (veh.kind === 'loco') ctx.strokeRect(w * 0.7, h * 0.28, w * 0.12, h * 0.2);
    else { const n = Math.max(2, Math.floor(veh.len / 2.4)); for (let i = 0; i < n; i++) ctx.strokeRect(i * w / n + s * 0.25, h * 0.28, w / n - s * 0.5, h * 0.2); }
    [0.16, 0.84].forEach(p => {
      const bx = w * p;
      ctx.strokeRect(bx - s * 1.1, h, s * 2.2, s * 0.35);
      ctx.beginPath(); ctx.arc(bx - s * 0.6, h + s * 0.8, s * 0.38, 0, 7); ctx.arc(bx + s * 0.6, h + s * 0.8, s * 0.38, 0, 7); ctx.stroke();
    });
    ctx.restore();
  }
  TS.drawSide = drawSide;

  /* ══════════ Écrans ══════════ */
  const steps = [stepVoyage, stepLoco, stepCompo, stepRoute, stepDepart];
  function render() {
    document.querySelectorAll('#suSteps li').forEach((li, i) => {
      li.classList.toggle('on', i === st.step); li.classList.toggle('done', i < st.step);
      li.onclick = () => { if (i < st.step || canGo(i)) { st.step = i; render(); } };
    });
    $('#setup').classList.toggle('is-home', st.step === 0); $('#setup').classList.toggle('is-titre', titre);
    const b = $('#suBody'); b.innerHTML = ''; b.scrollTop = 0;
    steps[st.step](b);
    $('#suPrev').style.visibility = titre ? 'hidden' : 'visible';
    $('#suNext').textContent = st.step === 4 ? 'Prendre le service ▶' : titre ? 'Jouer' : 'Suivant →';
    updateNav();
  }
  function canGo(i) {
    if (i >= 1 && !st.cat) return false;
    if (i >= 2 && !(st.loco && TS.LOCO[st.loco] && TS.LOCO[st.loco].cat === st.cat)) return false;
    if (i >= 3 && !st.wagon) return false;
    if (i >= 4 && !(st.from && st.to && st.from !== st.to)) return false;
    return true;
  }
  function updateNav() {
    $('#suNext').disabled = !titre && !canGo(st.step + 1 > 4 ? 4 : st.step + 1);
    const parts = [];
    if (st.cat) parts.push(st.cat === 'pax' ? 'Voyageurs' : 'Marchandises');
    if (st.loco && canGo(2)) parts.push(TS.LOCO[st.loco].name);
    if (st.wagon && canGo(3)) { const c = TS.buildConsist(consistCfg()); parts.push(c.vehicles.length + ' véh. · ' + Math.round(c.len) + ' m · ' + Math.round(c.mass) + ' t'); }
    if (st.from && st.to) parts.push(TS.STATION[st.from].n + ' → ' + TS.STATION[st.to].n);
    $('#suSummary').textContent = parts.join('  ·  ');
  }
  const consistCfg = () => ({ loco: st.loco, locoLiv: st.locoLiv, wagon: st.wagon, wagonLiv: st.wagonLiv, count: st.count, cars: st.cars });

  /* 1 — Voyage : hall d'accueil, les deux services sont deux lignes du tableau */
  function stepVoyage(b) {
    const hall = el('div', 'hall', HALL_SVG);
    const top = el('div', 'hall-top');
    const bd = el('div', 'board hall-board');
    bd.append(el('div', 'b-title', '<span>Hall des départs</span><small>choisissez votre service</small>'));
    const hd = el('div', 'b-head');
    ['Service', 'Départ', 'Voie', 'Statut'].forEach(h => hd.append(el('span', '', h)));
    bd.append(hd);
    const SERV = [
      ['pax', 'VOYAGEURS', 'Intercités, TER, TGV : arrêts en gare, portes, horaire et ponctualité.', '08:14', 3],
      ['fret', 'MARCHANDISES', 'Trains lourds jusqu’à 750 m : citernes, conteneurs, céréales. Freinage long.', '09:40', 5],
    ];
    SERV.forEach(([id, name, desc, hr, voie], r) => {
      const row = el('div', 'b-row b-pick' + (st.cat === id ? ' sel' : ''));
      row.setAttribute('role', 'button'); row.tabIndex = 0; row.setAttribute('aria-pressed', String(st.cat === id));
      row.append(flapCell(name, 13, '', r * 12), flapCell(hr, 5, 'hr', r * 12 + 13), flapCell(voie, 2, '', r * 12 + 18), flapCell('OUVERT', 6, 'ok', r * 12 + 20), el('span', 'b-desc', esc(desc)));
      const pick = () => { if (st.cat !== id) { st.cat = id; st.loco = null; st.wagon = null; st.cars = []; } save(); render(); };
      row.onclick = pick;
      row.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } };
      bd.append(row);
    });
    top.append(bd, clockEl());
    hall.append(top);
    b.append(hall);
    setClock();
  }

  /* 2 — Engin moteur */
  function stepLoco(b) {
    b.append(el('h2', 'su-title', 'Choisissez l\'engin moteur'));
    const g = el('div', 'grid3 engines');
    TS.LOCOS.filter(l => l.cat === st.cat).forEach(l => {
      const kind = l.kind === 'loco' ? 'Locomotive' : l.kind === 'tgv' ? 'Rame TGV' : 'Automotrice';
      const c = el('button', 'card loco' + (st.loco === l.id ? ' sel' : ''));
      const cv = el('canvas', 'side'); cv.width = 520; cv.height = 110;
      c.innerHTML = `<h3>${esc(l.name)}</h3><p>${esc(l.sub)}</p>`;
      c.prepend(cv);
      c.append(el('div', 'specs', `<span class="tag ${l.trac}">${l.trac === 'elec' ? 'Électrique' + (l.bi ? ' · bicourant' : '') : 'Diesel'}</span><span class="tag">${kind}</span>
        <dl><dt>V max</dt><dd>${l.vmax} km/h</dd><dt>Puissance</dt><dd>${l.power.toLocaleString('fr-FR')} kW</dd><dt>Effort</dt><dd>${l.fmax} kN</dd><dt>Masse</dt><dd>${l.mass} t</dd></dl>`));
      c.onclick = () => {
        if (st.loco !== l.id) {
          st.loco = l.id; st.locoLiv = l.liv[0].slice(1);
          if (l.kind !== 'loco') { st.wagon = l.wagon; st.count = l.wdef; st.cars = []; }
          else if (!l.wagons.includes(st.wagon)) { st.wagon = null; st.cars = []; }
        }
        save(); render();
      };
      g.append(c);
      requestAnimationFrame(() => {
        const ctx = cv.getContext('2d'); ctx.clearRect(0, 0, cv.width, cv.height);
        const veh = { kind: 'loco', model: l.model, len: l.len, liv: (st.loco === l.id && st.locoLiv) || l.liv[0].slice(1), trac: l.trac };
        const s = 22; drawSide(ctx, (cv.width - l.len * s) / 2, 8, s, veh);
      });
    });
    b.append(g);
    const L = st.loco && TS.LOCO[st.loco];
    if (L && L.cat === st.cat) {
      const lv = el('div', 'livery');
      lv.append(el('h4', '', 'Livrée de ' + esc(L.name)));
      const row = el('div', 'swatches');
      L.liv.forEach(([n, a, c]) => {
        const sw = el('button', 'sw' + (st.locoLiv && st.locoLiv[0] === a && st.locoLiv[1] === c ? ' sel' : ''), `<i style="background:linear-gradient(135deg,${a} 55%,${c} 55%)"></i>${esc(n)}`);
        sw.onclick = () => { st.locoLiv = [a, c]; save(); render(); };
        row.append(sw);
      });
      const cu = el('label', 'sw custom', `<i></i>Personnalisée <input type="color" value="${st.locoLiv ? st.locoLiv[0] : '#cccccc'}"><input type="color" value="${st.locoLiv ? st.locoLiv[1] : '#c0392b'}">`);
      const [i1, i2] = cu.querySelectorAll('input');
      const upd = () => { st.locoLiv = [i1.value, i2.value]; save(); updateNav(); b.querySelectorAll('canvas.side').forEach(c => { }); render(); };
      i1.onchange = upd; i2.onchange = upd;
      row.append(cu);
      lv.append(row);
      b.append(lv);
    }
  }

  /* 3 — Composition */
  function stepCompo(b) {
    const L = TS.LOCO[st.loco];
    b.append(el('h2', 'su-title', L.kind === 'loco' ? 'Composez votre train' : 'Composition de la rame'));
    if (L.kind === 'loco') {
      b.append(el('p', 'note', 'Un seul type de véhicule par train : le premier choisi s\'applique à toute la rame. Vous personnalisez ensuite chaque véhicule.'));
      const g = el('div', 'grid3 small');
      L.wagons.forEach(id => {
        const W = TS.WAGONS[id];
        const c = el('button', 'card wag' + (st.wagon === id ? ' sel' : ''));
        const cv = el('canvas', 'side'); cv.width = 420; cv.height = 90;
        c.append(cv, el('h3', '', esc(W.name)), el('p', '', `${W.len} m · ${Array.isArray(W.m) ? W.m[0] + '–' + W.m[1] : W.m} t · ${W.vmax} km/h${W.seats ? ' · ' + W.seats + ' places' : ''}`));
        c.onclick = () => { if (st.wagon !== id) { st.wagon = id; st.wagonLiv = W.liv[0].slice(1); st.cars = []; st.count = W.cat === 'fret' ? 18 : 8; } save(); render(); };
        g.append(c);
        requestAnimationFrame(() => { const ctx = cv.getContext('2d'); const s = 14; drawSide(ctx, (cv.width - W.len * s) / 2, 14, s, { kind: 'car', model: W.model, len: W.len, liv: W.liv[0].slice(1), opt: W.def, idx: 1 }); });
      });
      b.append(g);
    }
    if (!st.wagon) return;
    const W = TS.WAGONS[st.wagon];
    const maxN = L.kind === 'loco' ? (W.cat === 'fret' ? 32 : 14) : L.wmax;
    const minN = L.kind === 'loco' ? 1 : L.wmin;
    st.count = TS.clamp(st.count, minN, maxN);
    const box = el('div', 'compo');
    const ctl = el('div', 'compo-ctl');
    ctl.innerHTML = `<label class="field">Nombre de ${W.cat === 'fret' ? 'wagons' : 'voitures'} <output>${st.count}</output>
      <input type="range" min="${minN}" max="${maxN}" value="${st.count}"></label>`;
    const rg = ctl.querySelector('input');
    rg.oninput = () => { st.count = +rg.value; ctl.querySelector('output').textContent = st.count; drawPreview(); infos(); save(); updateNav(); };
    if (!W.fixed) {
      const lv = el('div', 'swatches');
      W.liv.forEach(([n, a, c]) => {
        const sw = el('button', 'sw' + (st.wagonLiv && st.wagonLiv[0] === a && st.wagonLiv[1] === c ? ' sel' : ''), `<i style="background:linear-gradient(135deg,${a} 55%,${c === 'mix' ? 'conic-gradient(#2c5aa0,#a8322b,#d9a521,#3d7a4a)' : c} 55%)"></i>${esc(n)}`);
        if (c === 'mix') sw.querySelector('i').style.background = 'linear-gradient(90deg,#2c5aa0 25%,#a8322b 25% 50%,#d9a521 50% 75%,#3d7a4a 75%)';
        sw.onclick = () => { st.wagonLiv = [a, c]; save(); render(); };
        lv.append(sw);
      });
      const cu = el('label', 'sw custom', `<i></i>Personnalisée <input type="color" value="${st.wagonLiv ? st.wagonLiv[0] : '#cccccc'}"><input type="color" value="${st.wagonLiv && st.wagonLiv[1] !== 'mix' ? st.wagonLiv[1] : '#c0392b'}">`);
      const [i1, i2] = cu.querySelectorAll('input');
      i1.onchange = i2.onchange = () => { st.wagonLiv = [i1.value, i2.value]; save(); render(); };
      lv.append(cu);
      ctl.append(el('h4', '', 'Livrée des ' + (W.cat === 'fret' ? 'wagons' : 'voitures')), lv);
    }
    const all = el('div', 'allopts');
    all.append(el('span', '', 'Appliquer à tous : '));
    W.opts.forEach((o, i) => { const bt = el('button', 'chip', esc(o)); bt.onclick = () => { st.cars = Array(st.count).fill(i); save(); drawPreview(); infos(); }; all.append(bt); });
    ctl.append(all);
    box.append(ctl);
    const pv = el('div', 'preview');
    const cv = el('canvas'); pv.append(cv);
    const tip = el('div', 'pv-tip', 'Cliquez un véhicule pour changer sa configuration (' + W.opts.join(' / ') + ').');
    box.append(pv, tip);
    const inf = el('div', 'infos'); box.append(inf);
    b.append(box);
    let hits = [];
    function drawPreview() {
      const c = TS.buildConsist(consistCfg());
      const s = 9, pad = 12;
      cv.width = Math.max(pv.clientWidth - 2, c.len * s + pad * 2); cv.height = 70;
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.strokeStyle = '#3d4652'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, 54.5); ctx.lineTo(cv.width, 54.5); ctx.stroke(); // voie, trait fin
      hits = [];
      // tête à droite
      c.vehicles.forEach(v => {
        const x = pad + (c.len - v.off - v.len) * s;
        drawSide(ctx, x, 14, s, v, v.kind === 'car' && v.idx === st.sel);
        if (v.kind === 'car') hits.push([x, x + v.len * s, v.idx]);
      });
      pv.scrollLeft = pv.scrollWidth;
    }
    cv.onclick = e => {
      const r = cv.getBoundingClientRect(); const x = (e.clientX - r.left) * cv.width / r.width;
      const h = hits.find(h => x >= h[0] && x <= h[1]); if (!h) return;
      const i = h[2]; st.sel = i;
      const cur = st.cars[i] !== undefined ? st.cars[i] : W.def;
      for (let k = 0; k < st.count; k++) if (st.cars[k] === undefined) st.cars[k] = W.def;
      st.cars[i] = (cur + 1) % W.opts.length;
      save(); drawPreview(); infos();
    };
    function infos() {
      const c = TS.buildConsist(consistCfg());
      const counts = {};
      c.vehicles.filter(v => v.kind === 'car').forEach(v => counts[v.optName] = (counts[v.optName] || 0) + 1);
      inf.innerHTML = `<div class="kpi"><b>${Math.round(c.len)} m</b><span>Longueur</span></div><div class="kpi"><b>${Math.round(c.mass)} t</b><span>Masse</span></div>
        <div class="kpi"><b>${c.vmax} km/h</b><span>Vitesse limite</span></div><div class="kpi"><b>${c.brakedPct} %</b><span>Masse freinée</span></div>
        ${c.seats ? `<div class="kpi"><b>${c.seats}</b><span>Places</span></div>` : ''}
        <div class="kpi wide"><span>${Object.entries(counts).map(([k, n]) => n + ' × ' + esc(k)).join(' · ')}</span></div>`;
    }
    requestAnimationFrame(() => { drawPreview(); infos(); });
  }

  /* 4 — Itinéraire */
  function corridor() {
    if (!st.from || !st.to) return [];
    const A = TS.STATION[st.from], B = TS.STATION[st.to];
    const k = Math.cos(46.5 * Math.PI / 180) * 111, ky = 111;
    const ax = A.lon * k, ay = A.lat * ky, bx = B.lon * k, by = B.lat * ky;
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy, L = Math.sqrt(L2);
    const out = [];
    TS.STATIONS.forEach(S => {
      if (S === A || S === B) return;
      const px = S.lon * k - ax, py = S.lat * ky - ay;
      const t = (px * dx + py * dy) / L2;
      if (t <= 0.02 || t >= 0.98) return;
      const d = Math.abs(px * dy - py * dx) / L;
      if (d < Math.max(28, L * 0.11)) out.push({ S, t, d });
    });
    out.sort((a, b) => a.t - b.t);
    // ne garder qu'une gare parisienne / doublons très proches
    return out.filter((o, i) => !(i && TS.dist(o.S, out[i - 1].S) < 8)).slice(0, 14);
  }
  function legs() {
    const A = TS.STATION[st.from], B = TS.STATION[st.to];
    if (!st.corridor.length) st.corridor = corridor();
    const pts = [{ st: A, stop: true }].concat(st.corridor.map(o => ({ st: o.S, stop: !!st.stops[o.S.id] })), [{ st: B, stop: true }]);
    pts.forEach((p, i) => { p.dist = i ? Math.max(4, TS.dist(pts[i - 1].st, p.st) * 1.13) : 0; });
    return pts;
  }
  function stepRoute(b) {
    b.append(el('h2', 'su-title', 'Itinéraire'));
    const wrap = el('div', 'route');
    const mapBox = el('div', 'map');
    const cv = el('canvas'); mapBox.append(cv);
    const side = el('div', 'route-side');
    const opts = TS.STATIONS.slice().sort((a, b) => a.n.localeCompare(b.n, 'fr')).map(s => `<option value="${s.id}">${esc(s.n)}</option>`).join('');
    side.innerHTML = `<label class="field">Gare de départ<select id="rFrom"><option value="">— choisir —</option>${opts}</select></label>
      <label class="field">Gare d'arrivée<select id="rTo"><option value="">— choisir —</option>${opts}</select></label>
      <p class="hint" id="rHint"></p><div id="rList" class="stops"></div><div id="rTot" class="infos"></div>`;
    wrap.append(mapBox, side);
    b.append(wrap);
    const sf = side.querySelector('#rFrom'), stt = side.querySelector('#rTo');
    sf.value = st.from || ''; stt.value = st.to || '';
    sf.onchange = () => { st.from = sf.value || null; st.pickMode = 'to'; recompute(); };
    stt.onchange = () => { st.to = stt.value || null; recompute(); };
    function recompute(keep) {
      st.corridor = corridor();
      if (!keep) { st.stops = {}; st.corridor.forEach(o => { if (o.S.q >= 6 || TS.LOCO[st.loco].kind === 'emu') st.stops[o.S.id] = true; }); }
      save(); list(); draw(); updateNav();
    }
    function list() {
      const L = side.querySelector('#rList');
      side.querySelector('#rHint').textContent = !st.from ? 'Cliquez une gare sur la carte pour le départ.' : !st.to ? 'Cliquez maintenant la gare d\'arrivée.' : 'Gares sur le parcours : cochez celles où le train marque l\'arrêt.';
      L.innerHTML = '';
      if (!st.from || !st.to) { side.querySelector('#rTot').innerHTML = ''; return; }
      const lg = legs();
      const L0 = TS.LOCO[st.loco];
      const c = TS.buildConsist(consistCfg());
      const total = lg.reduce((a, p) => a + p.dist, 0);
      const vAvg = Math.min(c.vmax, L0.kind === 'tgv' && total > 120 ? 250 : total > 150 ? 150 : 115) * 0.85;
      const nStops = lg.filter((p, i) => p.stop && i && i < lg.length - 1).length;
      const mins = Math.round(total / vAvg * 60 + nStops * 3);
      // tableau de la ligne : destination, heure prévue, voie, retard prévu, distance cumulée
      let cum = 0, t = st.hour * 3600;
      lg.forEach((p, i) => {
        cum += p.dist;
        if (i) t += p.dist / vAvg * 3600;
        const row = el('label', 'stop' + (i === 0 || i === lg.length - 1 ? ' end' : ''));
        row.style.setProperty('--i', i);
        const fixed = i === 0 || i === lg.length - 1;
        row.innerHTML = `<input type="checkbox" ${p.stop ? 'checked' : ''} ${fixed ? 'disabled' : ''} aria-label="Arrêt à ${esc(p.st.n)}"><span class="nm">${esc(p.st.n)}</span><span class="hr">${TS.fmtTime(t)}</span><span class="q">Voie ${1 + (i % Math.max(1, p.st.q))}</span><span class="rt">OK</span><span class="km">${Math.round(cum)} km</span>`;
        if (!fixed) row.querySelector('input').onchange = e => { st.stops[p.st.id] = e.target.checked; save(); list(); draw(); };
        L.append(row);
        if (p.stop && i && i < lg.length - 1) t += 180;
      });
      side.querySelector('#rTot').innerHTML = `<div class="kpi"><b>${Math.round(cum)} km</b><span>Longueur de ligne</span></div><div class="kpi"><b>${nStops}</b><span>Arrêts intermédiaires</span></div><div class="kpi"><b>≈ ${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, '0')}</b><span>Durée en temps réel ×1</span></div>`;
    }
    // carte
    let proj;
    function draw() {
      const w = mapBox.clientWidth, h = mapBox.clientHeight || 480;
      const dpr = Math.min(2, devicePixelRatio || 1);
      cv.width = w * dpr; cv.height = h * dpr; cv.style.width = w + 'px'; cv.style.height = h + 'px';
      const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const kx = Math.cos(46.5 * Math.PI / 180);
      const minX = -4.9 * kx, maxX = 8.3 * kx, minY = 42.2, maxY = 51.2;
      const sc = Math.min((w - 30) / (maxX - minX), (h - 30) / (maxY - minY));
      const ox = (w - (maxX - minX) * sc) / 2, oy = (h - (maxY - minY) * sc) / 2;
      proj = (lat, lon) => [ox + (lon * kx - minX) * sc, oy + (maxY - lat) * sc];
      ctx.clearRect(0, 0, w, h);
      ctx.beginPath();
      TS.FRANCE.forEach(([la, lo], i) => { const [x, y] = proj(la, lo); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,255,255,.035)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 1.2; ctx.stroke();
      const acc = ACC;
      if (st.from && st.to) {
        const lg = legs();
        ctx.strokeStyle = acc; ctx.lineWidth = 3; ctx.lineJoin = 'round';
        ctx.beginPath(); lg.forEach((p, i) => { const [x, y] = proj(p.st.lat, p.st.lon); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke();
      }
      const onRoute = new Set(st.from && st.to ? legs().map(p => p.st.id) : []);
      TS.STATIONS.forEach(S => {
        const [x, y] = proj(S.lat, S.lon);
        const isEnd = S.id === st.from || S.id === st.to;
        const r = isEnd ? 6 : S.q >= 8 ? 4 : 3;
        ctx.beginPath(); ctx.arc(x, y, r, 0, 7);
        ctx.fillStyle = isEnd ? acc : onRoute.has(S.id) ? (st.stops[S.id] ? '#f2f2f2' : '#8892a4') : 'rgba(255,255,255,.35)';
        ctx.fill();
        if (isEnd || onRoute.has(S.id) || S.q >= 8) {
          ctx.font = (isEnd ? '600 14px ' : '13px ') + "'Barlow Condensed', sans-serif";
          ctx.fillStyle = isEnd ? '#fff' : 'rgba(226,232,240,.7)';
          ctx.fillText(S.n.replace(/-(Gare-de-|Ville|Saint-Jean|Part-Dieu|Matabiau|Saint-Charles|Flandres|Saint-Roch).*$/, ''), x + 7, y + 4);
        }
      });
    }
    cv.onclick = e => {
      const r = cv.getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top;
      let best = null, bd = 18;
      TS.STATIONS.forEach(S => { const [sx, sy] = proj(S.lat, S.lon); const d = Math.hypot(sx - x, sy - y); if (d < bd) { bd = d; best = S; } });
      if (!best) return;
      if (!st.from || (st.from && st.to) && st.pickMode === 'from') { st.from = best.id; st.to = null; st.pickMode = 'to'; }
      else if (best.id !== st.from) { st.to = best.id; st.pickMode = 'from'; }
      sf.value = st.from || ''; stt.value = st.to || '';
      recompute();
    };
    requestAnimationFrame(() => { st.corridor = corridor(); list(); draw(); });
    window.addEventListener('resize', draw, { once: true });
  }

  /* 5 — Départ */
  function stepDepart(b) {
    const L = TS.LOCO[st.loco], c = TS.buildConsist(consistCfg());
    const lg = legs();
    b.append(el('h2', 'su-title', 'Prise de service'));
    const g = el('div', 'grid2');
    const a = el('div', 'panel');
    a.innerHTML = `<h4>Service</h4>
      <label class="field">Heure de prise de service <select id="dHour">${Array.from({ length: 18 }, (_, i) => i + 5).map(h => `<option value="${h}" ${h === st.hour ? 'selected' : ''}>${String(h).padStart(2, '0')}:00</option>`).join('')}</select></label>
      <label class="check"><input type="checkbox" id="dHelp" ${st.help ? 'checked' : ''}> Aides à la conduite (signal suivant, vitesse conseillée, mise en évidence des commandes)</label>
      <p class="note">Le départ est prévu 12 minutes après la prise de service, le temps de réaliser la visite et les essais. L'accélération du temps (×1 à ×10) est disponible en cabine.</p>`;
    const bb = el('div', 'panel');
    bb.innerHTML = `<h4>Résumé</h4><dl class="sum">
      <dt>Engin</dt><dd>${esc(L.name)}</dd><dt>Composition</dt><dd>${c.vehicles.length} véhicules · ${Math.round(c.len)} m · ${Math.round(c.mass)} t</dd>
      <dt>Vitesse limite</dt><dd>${c.vmax} km/h</dd><dt>Parcours</dt><dd>${esc(lg[0].st.n)} → ${esc(lg[lg.length - 1].st.n)}</dd>
      <dt>Longueur</dt><dd>${Math.round(lg.reduce((a, p) => a + p.dist, 0))} km · ${lg.filter(p => p.stop).length - 2} arrêt(s) intermédiaire(s)</dd></dl>`;
    g.append(a, bb); b.append(g);
    a.querySelector('#dHour').onchange = e => { st.hour = +e.target.value; save(); };
    a.querySelector('#dHelp').onchange = e => { st.help = e.target.checked; save(); };
    const keys = el('div', 'panel keys');
    keys.innerHTML = `<h4>Commandes clavier</h4><div class="kgrid">
      <span><kbd>Z</kbd>/<kbd>S</kbd> Manipulateur traction + / −</span><span><kbd>D</kbd>/<kbd>F</kbd> Robinet de frein : desserrer / serrer</span>
      <span><kbd>Espace</kbd> Pédale VACMA</span><span><kbd>Entrée</kbd> Acquittement (répétition des signaux)</span>
      <span><kbd>K</kbd> Avertisseur</span><span><kbd>U</kbd> Urgence</span><span><kbd>P</kbd> Portes (côté quai / fermeture)</span>
      <span><kbd>C</kbd> Vue cabine / extérieure</span><span><kbd>H</kbd> Masquer le pupitre</span><span><kbd>Tab</kbd> Check-list</span>
      <span><kbd>M</kbd> Documents de bord</span><span><kbd>+</kbd>/<kbd>−</kbd> Accélération du temps</span><span><kbd>Échap</kbd> Pause</span></div>
      <p class="note">À la souris : cliquez les boutons du pupitre, glissez les manettes, faites glisser la vue pour regarder autour.</p>`;
    b.append(keys);
  }

  function start() {
    const L = TS.LOCO[st.loco];
    const c = TS.buildConsist(consistCfg());
    const lg = legs();
    const rnd = Math.random;
    const num = L.kind === 'tgv' ? 'TGV ' + (6100 + Math.floor(rnd() * 800)) : L.kind === 'emu' ? 'TER ' + (860000 + Math.floor(rnd() * 9000)) :
      L.cat === 'pax' ? 'IC ' + (3600 + Math.floor(rnd() * 300)) : (L.trac === 'elec' ? '4' : '6') + (2000 + Math.floor(rnd() * 7000));
    const cfg = {
      loco: L, wagon: TS.WAGONS[st.wagon], consist: c, vehicles: c.vehicles, trainLen: c.len, mass: c.mass, vmax: c.vmax, adhMass: c.adh, brakeDecel: c.decel,
      brakedPct: c.brakedPct, seats: c.seats, legs: lg, startTime: st.hour * 3600, prepTime: 720, seed: Math.floor(Math.random() * 1e9), number: num, help: st.help,
    };
    $('#setup').hidden = true;
    TS.Main.start(cfg);
  }

  function init() {
    $('#suPrev').onclick = () => { if (st.step) st.step--; else titre = true; render(); };
    $('#suNext').onclick = () => { if (titre) { titre = false; render(); } else if (st.step === 4) start(); else if (canGo(st.step + 1)) { st.step++; render(); } };
    $('#suSet').onclick = () => TS.Cab.settings();
    setInterval(setClock, 10000);
    // titre du chargement en palettes (la lettre par palette, le reste est le texte du loader)
    const splitTitle = () => {
      const lh = document.querySelector('#game-loader h1');
      if (lh && !lh.querySelector('.fl')) { const t = lh.textContent; lh.textContent = ''; [...t].forEach((ch, k) => { const f = el('span', 'fl', ch === ' ' ? '&nbsp;' : esc(ch)); f.style.setProperty('--i', k); lh.append(f); }); }
    };
    splitTitle(); addEventListener('load', splitTitle); // le loader peut être ajouté après ce script
    render();
    window.GameLoader.ready();
  }
  return { init, show() { $('#setup').hidden = false; titre = true; st.step = 0; render(); } };
})();
