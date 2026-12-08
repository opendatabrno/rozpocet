/* Grafy rozpočtu Brna. Používá je dashboard (index.html) i samostatné grafy k vložení (brno-grafy.html).
   Rozpocet.karta(el, id, Q, D) vykreslí do prvku el kartu grafu id; D = Rozpocet.priprav(data.json). */
(function () {
'use strict';
const MN = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
/* jedna barva pro každou oblast, stejná ve všech grafech (pořadí jako data.json → ob) */
const CL = ['#e0454f', '#6ac6e6', '#5bbd84', '#e8891d', '#a06ad6', '#f2c14e', '#d4637a', '#3d9a9a', '#1f5fa8', '#8c564b',
  '#bcbd22', '#ff9da7', '#7f8c8d', '#9e1b32', '#76b7b2', '#b07aa1', '#c7a76c', '#2e7d32', '#264653', '#a3a3a3', '#c9c9c9'];
const lt = c => { const n = parseInt(c.slice(1), 16); return .299 * (n >> 16) + .587 * (n >> 8 & 255) + .114 * (n & 255) > 150; };
const nice = m => { const p = Math.pow(10, Math.floor(Math.log10(m))), r = m / p; return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 5 ? 5 : 10) * p; };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const cz = (v, d = 1) => v.toLocaleString('cs-CZ', { minimumFractionDigits: d, maximumFractionDigits: d });
const mld = (v, d = 1) => cz(v, d) + ' mld. Kč';
const k0 = v => (v >= 10 ? String(Math.round(v)) : cz(v, 1)) + ' Kč';
const sg = (v, d = 1) => (v > 0 ? '+' : v < 0 ? '−' : '') + cz(Math.abs(v), d);
const sum = a => a.reduce((x, y) => x + y, 0);
const barva = () => { const s = getComputedStyle(document.documentElement); return k => s.getPropertyValue('--' + k).trim(); };

/* ---------- příprava dat ---------- */
function priprav(DATA) {
  const D = { DATA, O: DATA.ob, Y: DATA.yrs.slice(), MN };
  D.isP = y => DATA.mes[y] < 12;
  D.done = D.Y.filter(y => !D.isP(y));
  D.FY = D.Y[0]; D.LY = D.done[D.done.length - 1]; D.PY = D.Y.filter(D.isP)[0];
  D.ex = y => sum(DATA.sk[y]) / 1e6;                  // mld. Kč
  D.exS = y => sum(DATA.sch[y]) / 1e6;
  D.inc = y => DATA.prij && DATA.prij[y] != null ? DATA.prij[y] / 1e6 : null;
  D.incS = y => DATA.psch && DATA.psch[y] != null ? DATA.psch[y] / 1e6 : null;
  D.obd = y => D.isP(y) ? `leden až ${MN[DATA.mes[y] - 1]} ${y}` : String(y);
  /* stálé ceny: základ = poslední celý rok, pro který známe inflaci */
  const inf = DATA.infl || {};
  let B = null;
  for (const y of D.done) { if (y === D.FY || inf[y] != null) B = y; else break; }
  D.B = B && B > D.FY ? B : null;
  D.F = y => { let f = 1; for (let t = y + 1; t <= D.B; t++) f *= 1 + inf[t] / 100; return f; };
  D.konec = D.PY ? `${MN[DATA.mes[D.PY] - 1]} ${D.PY}` : `prosinec ${D.LY}`;
  D.zdroj = `Zdroj: <a href="https://monitor.statnipokladna.gov.cz/ucetni-jednotka/44992785" target="_blank" rel="noopener">MONITOR Státní pokladny</a> (Ministerstvo financí ČR), výkaz FIN 2-12 M, Statutární město Brno. Data do: ${D.konec}.`;
  return D;
}

/* ---------- popis grafů: nadpis podle obsahu, podtitul, výška pro iframe ---------- */
const GRAFY = {
  prehled: { stitek: 'Rozpočet Brna · přehled', nadpis: 'Hospodaření Brna v kostce', vyska: 750,
    sub: D => D.PY ? `Kolik město letos vybralo a utratilo (${D.obd(D.PY)}), jak dopadl rok ${D.LY} a kolik má majetku a dluhů.` : `Příjmy, výdaje a saldo za rok ${D.LY}, majetek a dluh.` },
  prijmy: { stitek: 'Příjmy a výdaje', nadpis: 'Příjmy a výdaje města', vyska: 720,
    sub: D => `Skutečné příjmy a výdaje v jednotlivých letech ${D.FY}–${D.LY}, v miliardách korun.` },
  cashflow: { stitek: 'Příjmy a výdaje', nadpis: 'Přebytek, nebo schodek?', vyska: 740,
    sub: D => `Roční saldo hospodaření: o kolik příjmy převýšily výdaje, nebo naopak.` },
  plan: { stitek: 'Plán a skutečnost', nadpis: 'Kolik se naplánovalo a kolik utratilo', vyska: 820,
    sub: D => 'Schválený rozpočet výdajů proti skutečně utraceným penězům, celkem nebo za jednu oblast.' },
  bankovka: { stitek: 'Na co jdou peníze', nadpis: 'Kam jde každá tisícikoruna', vyska: 1020,
    sub: D => 'Jak se skutečné výdaje města dělí mezi oblasti, přepočteno na 1000 Kč.',
    kc: { nadpis: 'Kam jdou peníze města', sub: D => 'Jak se skutečné výdaje města dělí mezi oblasti, v miliardách korun.' } },
  zmena: { stitek: 'Na co jdou peníze', nadpis: 'Kdo získal a kdo ztratil z každé tisícikoruny', vyska: 1060,
    sub: D => 'Změna podílu oblastí na výdajích mezi dvěma vybranými roky.',
    kc: { nadpis: 'Kde se utrácí víc a kde méně', sub: D => 'Změna skutečných výdajů oblastí mezi dvěma vybranými roky, v miliardách korun (běžné ceny).' } },
  vyvoj: { stitek: 'Na co jdou peníze', nadpis: 'Jak se mění podíl oblastí na výdajích', vyska: 870,
    sub: D => `Kolik korun z každé tisícikoruny šlo na vybrané oblasti v letech ${D.FY}–${D.LY}.` },
  vydaje: { stitek: 'Na co jdou peníze', nadpis: 'Kolik město utrácí za jednotlivé oblasti', vyska: 870,
    sub: D => `Skutečné výdaje vybraných oblastí v miliardách korun, ${D.FY}–${D.LY}.` },
  inflace: { stitek: 'Po očištění o inflaci', nadpis: 'Víc korun, nebo víc peněz?', vyska: 750,
    sub: D => `Výdaje města v běžných cenách a v cenách roku ${D.B}.` },
  rust: { stitek: 'Po očištění o inflaci', nadpis: 'Kde výdaje rostly i po inflaci', vyska: 960,
    sub: D => 'Reálná změna výdajů oblastí mezi dvěma roky, v cenách stejného roku.' },
};

/* ---------- kostra karty ---------- */
/* o.kompakt: verze pro dashboard (nižší grafy, „Jak číst“ a zdroj sbalené pod grafem) */
function karta(el, id, Q, D, o = {}) {
  const g = GRAFY[id] ? id : 'bankovka', real = Q.get('mira') === 'kc' && !!GRAFY[g].kc, G = real ? { ...GRAFY[g], ...GRAFY[g].kc } : GRAFY[g], komp = !!o.kompakt;
  el.classList.add('karta'); el.classList.toggle('kompakt', komp); el.dataset.graf = g;
  const stahni = Q.get('stahnout') === '0' ? '' : `<div class="stahni"><span>Stáhnout:</span><button type="button" data-f="png">obrázek PNG</button><button type="button" data-f="svg">SVG</button><button type="button" data-f="csv">data CSV</button></div>`;
  el.innerHTML = `<div class="kh">${komp ? '' : `<p class="stitek">${G.stitek}</p>`}<h2>${G.nadpis}</h2><p class="sub">${G.sub(D)}</p></div>
<div class="ctl"></div><div class="plot"></div><div class="info" aria-live="polite">&nbsp;</div>` +
    (komp ? `<div class="pata"><details class="jak"><summary>Jak číst graf a odkud jsou data</summary><div class="jak-obsah"><p class="hint"></p><footer></footer></div></details>${stahni}</div>`
      : `<p class="hint"></p><footer></footer>${stahni}`);
  const q = s => el.querySelector(s);
  const k = { el, Q, D, kompakt: komp, real, G, kh: q('.kh'), ctl: q('.ctl'), plot: q('.plot'), info: q('.info'), hint: q('.hint'), foot: q('footer'), C: barva(), csv: null, stav: () => '' };
  if (Q.get('nadpis') === '0') k.kh.style.display = 'none';
  if (Q.get('ovladani') === '0') k.ctl.style.display = 'none';
  if (Q.get('popis') === '0') k.hint.style.display = 'none';
  R[g](k);
  el.querySelectorAll('.stahni button').forEach(b => {
    if (b.dataset.f !== 'csv' && !k.plot.querySelector('svg')) b.hidden = true;
    if (b.dataset.f === 'csv' && !k.csv) b.hidden = true;
    b.onclick = () => stahnout(k, b.dataset.f);
  });
  return k;
}

/* ---------- stahování: data jako CSV (středník, desetinná čárka, pro český Excel), graf jako SVG nebo PNG ---------- */
const cislo = (v, d) => v == null || isNaN(v) ? '' : v.toFixed(d).replace('.', ',');
const csvText = rows => '﻿' + rows.map(r => r.map(c => typeof c === 'string' && /[;"\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c).join(';')).join('\r\n') + '\r\n';
const slug = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function ulozit(obsah, jmeno, typ) {
  const url = typeof obsah === 'string' && obsah.startsWith('data:') ? obsah : URL.createObjectURL(obsah instanceof Blob ? obsah : new Blob([obsah], { type: typ }));
  const a = document.createElement('a'); a.href = url; a.download = jmeno; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
/* písmo vložené do obrázku, aby PNG i SVG vypadaly stejně jako na webu (když se nepodaří stáhnout, použije se Arial) */
let pismoP = null;
const pismo = () => pismoP || (pismoP = fetch('https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Condensed:wght@400;600;700&display=swap')
  .then(r => r.text()).then(async css => {
    const bloky = css.split('/*').filter(b => /^\s*latin(-ext)?\s*\*\//.test(b)).map(b => '/*' + b);
    const out = await Promise.all(bloky.map(async b => {
      const u = (b.match(/url\(([^)]+)\)/) || [])[1]; if (!u) return '';
      const buf = await fetch(u).then(r => r.arrayBuffer()); let s = ''; const by = new Uint8Array(buf);
      for (let i = 0; i < by.length; i += 0x8000) s += String.fromCharCode.apply(null, by.subarray(i, i + 0x8000));
      return b.replace(u, 'data:font/woff2;base64,' + btoa(s));
    }));
    return out.join('\n');
  }).catch(() => ''));
function zalom(t, n) { const w = t.split(' '), r = []; let l = ''; w.forEach(x => { if ((l + ' ' + x).trim().length > n) { r.push(l); l = x; } else l = (l + ' ' + x).trim(); }); if (l) r.push(l); return r; }
async function svgObrazek(k) {
  const src = k.plot.querySelector('svg'), vb = src.viewBox.baseVal, W = vb.width, H = vb.height, C = k.C, G = k.G, P = 28;
  const c = src.cloneNode(true); c.querySelectorAll('.vod').forEach(e => e.remove());
  let y = P + 26, s = `<text x="${P}" y="${y}" font-size="26" font-weight="700" fill="${C('fg')}">${esc(G.nadpis.toUpperCase())}</text>`;
  zalom(G.sub(k.D) + (k.stav() ? ' ' + k.stav() + '.' : ''), 125).forEach(l => { y += 21; s += `<text x="${P}" y="${y}" font-size="15" fill="${C('mut')}">${esc(l)}</text>`; });
  if (k.leg) { y += 26; let x = P; k.leg.forEach(([cl, t, cara]) => { s += `<rect x="${x}" y="${y - (cara ? 7 : 11)}" width="${cara ? 18 : 12}" height="${cara ? 4 : 12}" rx="1" fill="${cl}"/><text x="${x + (cara ? 24 : 18)}" y="${y}" font-size="14" fill="${C('mut')}">${esc(t)}</text>`; x += 40 + t.length * 7.5; }); }
  y += 14;
  s += `<g transform="translate(${P} ${y})">${c.innerHTML}</g>`;
  const Hc = y + H + 46;
  s += `<text x="${P}" y="${Hc - 18}" font-size="12.5" fill="${C('mut')}">Zdroj: MONITOR Státní pokladny (MF ČR), Statutární město Brno, data do: ${esc(k.D.konec)} · data.brno.cz/pages/rozpocet-mesta</text>`;
  const f = await pismo();
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W + 2 * P}" height="${Hc}" viewBox="0 0 ${W + 2 * P} ${Hc}" font-family="'IBM Plex Sans Condensed','Arial Narrow',Arial,sans-serif">` +
    (f ? `<defs><style>${f}</style></defs>` : '') + `<rect width="100%" height="100%" fill="${C('bg')}"/>${s}</svg>`;
}
async function stahnout(k, f) {
  const g = k.el.dataset.graf, jm = 'brno-rozpocet-' + g + (k.stav() ? '-' + slug(k.stav()) : '');
  if (f === 'csv') return ulozit(csvText(k.csv()), jm + '.csv', 'text/csv;charset=utf-8');
  const svg = await svgObrazek(k);
  if (f === 'svg') return ulozit(svg, jm + '.svg', 'image/svg+xml');
  const img = new Image(), url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  img.onload = () => {
    const sc = 2, cv = document.createElement('canvas'); cv.width = img.width * sc; cv.height = img.height * sc;
    const x = cv.getContext('2d'); x.scale(sc, sc); x.drawImage(img, 0, 0); URL.revokeObjectURL(url);
    cv.toBlob(b => ulozit(b, jm + '.png', 'image/png'), 'image/png');
  };
  img.src = url;
}
/* všechna data v jedné tabulce: rok × oblast */
function vseCsv(D) {
  const DATA = D.DATA, r = [['Rok', 'Měsíců v roce', 'Oblast', 'Schválený rozpočet výdajů (tis. Kč)', 'Skutečné výdaje (tis. Kč)', 'Kč z každých 1000 Kč výdajů']];
  D.Y.forEach(y => D.O.forEach((o, i) => r.push([y, DATA.mes[y], o.n, cislo(DATA.sch[y][i], 0), cislo(DATA.sk[y][i], 0), cislo(DATA.z[y][i], 1)])));
  const p = [['Rok', 'Měsíců v roce', 'Příjmy (tis. Kč)', 'Schválené příjmy (tis. Kč)', 'Výdaje (tis. Kč)', 'Schválené výdaje (tis. Kč)', 'Saldo (tis. Kč)', 'Inflace (%)']];
  D.Y.forEach(y => { const i = DATA.prij?.[y], e = sum(DATA.sk[y]); p.push([y, DATA.mes[y], cislo(i, 0), cislo(DATA.psch?.[y], 0), cislo(e, 0), cislo(sum(DATA.sch[y]), 0), cislo(i != null ? i - e : null, 0), cislo(DATA.infl?.[y], 1)]); });
  return { oblasti: csvText(r), celkem: csvText(p) };
}

/* ---------- pomocné prvky ---------- */
function svgEl(k, W, H) {
  let s = k.plot.querySelector('svg');
  if (!s) { s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('role', 'img'); k.plot.appendChild(s); }
  s.setAttribute('viewBox', `0 0 ${W} ${H}`); s.setAttribute('aria-label', k.G.nadpis);
  return s;
}
function hover(k, svg) {
  svg.querySelectorAll('.bar').forEach(e => {
    const on = () => { svg.classList.add('dim'); e.classList.add('on'); k.info.textContent = e.dataset.t; };
    const off = () => { svg.classList.remove('dim'); e.classList.remove('on'); k.info.innerHTML = '&nbsp;'; };
    e.onmouseenter = on; e.onmouseleave = off; e.onclick = on;
  });
  /* spojnicové grafy: najetí na rok ukáže svislou čáru a body toho roku, nic nezešedne */
  svg.querySelectorAll('.rok').forEach(e => {
    const on = () => { svg.querySelectorAll('.rok.on').forEach(x => x.classList.remove('on')); e.classList.add('on'); k.info.textContent = e.dataset.t; };
    const off = () => { e.classList.remove('on'); k.info.innerHTML = '&nbsp;'; };
    e.onmouseenter = on; e.onmouseleave = off; e.onclick = on;
  });
}
function sel(k, opts, val, fn, label, parent) {
  const s = document.createElement('select'); if (label) s.setAttribute('aria-label', label);
  opts.forEach(([v, t]) => s.add(new Option(t, v))); s.value = String(val); s.onchange = () => fn(s.value);
  (parent || k.ctl).appendChild(s); return s;
}
function rozsah(k, ys, f, t, fn) {
  const box = document.createElement('div'); box.className = 'roky'; k.ctl.appendChild(box);
  const o = ys.map(y => [y, y]);
  sel(k, o, f, v => { f = +v; fn(f, t); }, 'Od roku', box);
  const l = document.createElement('label'); l.textContent = '→'; box.appendChild(l);
  sel(k, o, t, v => { t = +v; fn(f, t); }, 'Do roku', box);
}
function legenda(k, items) {
  const d = document.createElement('div'); d.className = 'legenda';
  k.leg = items;
  d.innerHTML = items.map(([c, t, cara]) => `<span><i class="${cara ? 'cara' : ''}" style="background:${c}"></i>${t}</span>`).join('');
  k.plot.before(d);
}
function osaY(C, L, R, T, ph, lo, hi, st, fmt) {
  let s = '';
  for (let v = lo; v <= hi + 1e-9; v += st) {
    const y = T + ph - (v - lo) / (hi - lo) * ph;
    s += `<line x1="${L}" x2="${R}" y1="${y}" y2="${y}" stroke="${Math.abs(v) < 1e-9 && lo < 0 ? C('axis') : C('grid')}"/><text x="${L - 8}" y="${y + 4}" text-anchor="end" font-size="12" fill="${C('mut')}">${fmt(v)}</text>`;
  }
  return s;
}
function popisky(ends, T, ph, gap = 15) {
  ends.sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < gap) ends[i].y = ends[i - 1].y + gap;
  for (let i = ends.length - 1; i >= 0; i--) { const m = i === ends.length - 1 ? T + ph : ends[i + 1].y - gap; if (ends[i].y > m) ends[i].y = m; }
  return ends;
}
/* spojnicový graf více řad: series = [{name, c, w, v:[...], fmt}] přes roky ys */
function cary(k, ys, series, o = {}) {
  const C = k.C, W = 1000, H = 420, L = 64, R = o.R || 170, T = 20, B = 40, pw = W - L - R, ph = H - T - B, n = Math.max(ys.length - 1, 1);
  const all = series.flatMap(s => s.v.filter(v => v != null));
  const top = Math.max(o.min || 0.1, ...all) * 1.06, st = nice(top / 5), mx = Math.ceil(top / st) * st;
  const X = j => L + j * pw / n, YY = v => T + ph - v / mx * ph;
  let s = osaY(C, L, W - R, T, ph, 0, mx, st, o.osa);
  ys.forEach((y, j) => { if (ys.length < 20 || j % 2 === 0 || j === ys.length - 1) s += `<text x="${X(j)}" y="${H - 14}" text-anchor="middle" font-size="12" fill="${C('mut')}">${y}</text>`; });
  const ends = [];
  series.forEach(se => {
    const pts = se.v.map((v, j) => v == null ? null : [X(j), YY(v), v, ys[j]]).filter(Boolean);
    if (!pts.length) return;
    s += `<g class="${o.roky ? 'rada' : 'bar'}" data-t="${esc(se.tip || (se.name + ': ' + pts.map(p => p[3] + ' ' + se.fmt(p[2])).join(' · ')))}"><title>${esc(se.name)}</title>
<polyline points="${pts.map(p => p[0] + ',' + p[1]).join(' ')}" fill="none" stroke="${se.c}" stroke-width="${se.w || 3.5}" stroke-linejoin="round" stroke-linecap="round"/>
${pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="${se.r || 4.5}" fill="${se.c}" stroke="${C('bg')}" stroke-width="2"><title>${p[3]}: ${se.fmt(p[2])}</title></circle>`).join('')}</g>`;
    const p = pts[pts.length - 1]; ends.push({ y: p[1], t: se.fmt(p[2]) + ' ' + se.name, c: se.c });
  });
  popisky(ends, T, ph).forEach(e => s += `<text x="${W - R + 10}" y="${e.y + 4}" font-size="13" font-weight="600" fill="${C('fg')}"><tspan fill="${e.c}">●</tspan> ${esc(e.t.length > 26 ? e.t.slice(0, 25) + '…' : e.t)}</text>`);
  if (o.roky) ys.forEach((y, j) => {
    const body = series.filter(se => se.v[j] != null).map(se => `<circle cx="${X(j)}" cy="${YY(se.v[j])}" r="7" fill="${se.c}" stroke="${C('bg')}" stroke-width="2.5"/>`).join('');
    s += `<g class="rok" data-t="${esc(o.roky(y, j))}"><rect x="${X(j) - pw / n / 2}" y="${T}" width="${pw / n}" height="${ph}" fill="${C('bg')}" fill-opacity="0"/>
<g class="vod"><line x1="${X(j)}" x2="${X(j)}" y1="${T}" y2="${T + ph}" stroke="${C('axis')}" stroke-dasharray="3 3"/>${body}</g></g>`;
  });
  if (!series.length) s += `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" font-size="16" fill="${C('mut')}">Vyberte oblasti nahoře</text>`;
  const svg = svgEl(k, W, H); svg.innerHTML = s; hover(k, svg);
}
/* vodorovné pruhy od nuly doleva/doprava: rows = [{lab, v, txt, tip, gray}] */
function pruhy(k, rows, o) {
  const C = k.C, W = 1000, LW = 250, RW = 90, bw = W - LW - RW, z0 = LW + bw / 2, RH = k.kompakt ? 21 : 30, H = rows.length * RH + 36, BH = RH - 10, FS = k.kompakt ? 13.5 : 15;
  const mx = Math.max(o.min, ...rows.map(r => Math.abs(r.v)));
  let s = `<text x="${z0 - 8}" y="14" text-anchor="end" font-size="13" fill="${C('mut')}">${o.levy}</text><text x="${z0 + 8}" y="14" font-size="13" fill="${C('mut')}">${o.pravy}</text>`;
  rows.forEach((r, i) => {
    const y = 30 + i * RH, len = Math.abs(r.v) / mx * (bw / 2 - 6), x = r.v >= 0 ? z0 : z0 - len, col = r.gray ? C('nom') : (r.v >= 0 ? C('plus') : C('minus'));
    s += `<g class="bar" data-t="${esc(r.tip)}"><title>${esc(r.lab)}</title><rect x="0" y="${y - 3}" width="${W}" height="${RH - 2}" fill="${C('bg')}" fill-opacity="0"/>
<text x="0" y="${y + BH / 2 + 5}" font-size="${FS}" fill="${C('fg')}">${esc(r.lab)}</text><rect x="${x}" y="${y}" width="${Math.max(len, 1)}" height="${BH}" rx="2" fill="${col}"/>
<text x="${r.v >= 0 ? z0 + len + 6 : z0 - len - 6}" y="${y + BH / 2 + 5}" text-anchor="${r.v >= 0 ? 'start' : 'end'}" font-size="${FS - 1}" font-weight="600" fill="${C('fg')}">${r.txt}</text></g>`;
  });
  s += `<line x1="${z0}" x2="${z0}" y1="22" y2="${H - 8}" stroke="${C('axis')}"/>`;
  const svg = svgEl(k, W, H); svg.innerHTML = s; hover(k, svg);
}

/* ---------- jednotlivé grafy ---------- */
const R = {};

R.prehled = function (k) {
  const { D, C } = k, DATA = D.DATA, M = D.PY ? DATA.mes[D.PY] : 12;
  const dl = (c, t, v, sm) => `<div style="--c:${c}"><span>${t}</span><b>${v}</b><small>${sm}</small></div>`;
  const rok = (y, cmp) => {
    const i = D.inc(y), e = D.ex(y), s = i - e, iS = D.incS(y), eS = D.exS(y);
    const pr = (a, b) => b ? `plnění ${Math.round(a / b * 100)} % schváleného rozpočtu` : '';
    const mz = (a, b) => b ? `${sg((a / b - 1) * 100, 0)} % proti roku ${y - 1}` : '';
    return `<div class="dl">${dl(C('plus'), 'Příjmy', mld(i), cmp ? mz(i, D.inc(y - 1)) : pr(i, iS))}${dl(C('minus'), 'Výdaje', mld(e), cmp ? mz(e, D.ex(y - 1)) : pr(e, eS))}${dl(s >= 0 ? C('plus') : C('minus'), s >= 0 ? 'Přebytek' : 'Schodek', mld(Math.abs(s)), 'příjmy minus výdaje')}</div>`;
  };
  let h = '';
  if (D.PY) h += `<p class="radek">Rok ${D.PY} průběžně · leden až ${MN[M - 1]}</p>` + rok(D.PY, false);
  h += `<p class="radek">Rok ${D.LY} · celý rok</p>` + rok(D.LY, true);
  const rz = DATA.rozvaha;
  if (rz) {
    const [ry, rm] = rz.obdobi.split('-').map(Number), kd = new Date(ry, rm, 0).toLocaleDateString('cs-CZ');
    const pv = rz.predchozi, zm = key => pv ? `${sg((rz[key] - pv[key]) / 1e6)} mld. Kč od konce roku ${pv.obdobi.slice(0, 4)}` : '';
    h += `<p class="radek">Majetek a dluh · stav k ${kd}</p><div class="dl">` +
      dl(C('acc'), 'Majetek', mld(rz.majetek / 1e6), zm('majetek')) +
      dl(C('acc'), 'Peníze na účtech', mld(rz.uspory / 1e6), zm('uspory')) +
      dl(C('minus'), 'Závazky', mld(rz.zavazky / 1e6), zm('zavazky')) +
      dl(C('minus'), 'Dluh', mld(rz.dluh / 1e6), zm('dluh')) + '</div>';
  }
  k.plot.innerHTML = h;
  k.csv = () => {
    const r = [['Ukazatel', 'Období', 'Hodnota (mld. Kč)', 'Schválený rozpočet (mld. Kč)']];
    [D.PY, D.LY].filter(Boolean).forEach(y => { const i = D.inc(y), e = D.ex(y); r.push(['Příjmy', D.obd(y), cislo(i, 3), cislo(D.incS(y), 3)], ['Výdaje', D.obd(y), cislo(e, 3), cislo(D.exS(y), 3)], ['Saldo', D.obd(y), cislo(i - e, 3), '']); });
    if (rz) [['Majetek', 'majetek'], ['Peníze na účtech', 'uspory'], ['Závazky', 'zavazky'], ['Dluh', 'dluh']].forEach(([t, key]) => r.push([t, 'stav ke konci ' + rz.obdobi, cislo(rz[key] / 1e6, 3), '']));
    return r;
  };
  k.hint.textContent = D.PY ? `Průběžná čísla za rok ${D.PY} zahrnují jen první měsíce roku. Saldo se během roku výrazně mění, protože část příjmů přichází nerovnoměrně a velké investice se platí hlavně na konci roku.` : '';
  k.foot.innerHTML = D.zdroj + ' Příjmy a výdaje jsou po konsolidaci, bez převodů mezi vlastními účty a fondy města. Majetek, závazky, dluh a peníze na účtech pocházejí z rozvahy, která se zveřejňuje čtvrtletně.';
};

R.bankovka = function (k) {
  const { D, C, Q } = k, DATA = D.DATA, YRS = D.Y.map(String);
  let cur = YRS.includes(Q.get('rok')) ? Q.get('rok') : String(D.LY), timer = null;
  const tl = (t, lab) => { const b = document.createElement('button'); b.className = 'tl'; b.textContent = t; b.setAttribute('aria-label', lab); k.ctl.appendChild(b); return b; };
  const prev = tl('‹', 'Předchozí rok');
  const s = sel(k, YRS.map(y => [y, D.isP(+y) ? `${y} (leden až ${MN[DATA.mes[y] - 1]})` : y]), cur, v => { stop(); cur = v; draw(); }, 'Rok');
  const next = tl('›', 'Další rok'), play = tl('▶', 'Přehrát roky'); play.setAttribute('aria-pressed', 'false');
  const ul = document.createElement('ul'); ul.className = 'seznam'; k.info.after(ul);
  const real = k.real, mz = (y, i) => DATA.sk[y][i] / 1e6;
  const hod = (V, i) => real ? cz(mz(cur, i)) + ' mld.' : k0(V[i]);
  const popis = (V, i) => real ? `${D.O[i].n}: ${mld(mz(cur, i), 2)} (${cz(V[i])} Kč z každých 1000 Kč)` : `${D.O[i].n}: ${cz(V[i])} Kč z každých 1000 Kč`;
  k.stav = () => 'rok ' + cur;
  k.csv = () => real ? [['Rok', ...D.O.map(o => o.n + ' (mld. Kč)')], ...D.Y.map(y => [D.obd(y), ...DATA.sk[y].map(v => cislo(v / 1e6, 3))])]
    : [['Rok', ...D.O.map(o => o.n + ' (Kč z 1000 Kč)')], ...D.Y.map(y => [D.obd(y), ...DATA.z[y].map(v => cislo(v, 1))])];
  function bg(H) {
    if (real) return `<rect width="1000" height="${H}" fill="${C('soft')}"/>`;
    let s = `<rect width="1000" height="${H}" fill="#e9efe7"/>`;
    for (let i = 0; i < 22; i++) { let p = ''; for (let x = 0; x <= 1000; x += 8) p += (x ? 'L' : 'M') + x + ' ' + (20 + i * 19 + 9 * Math.sin(x * .03 + i * .5)).toFixed(1); s += `<path d="${p}" fill="none" stroke="#5f8a74" stroke-opacity=".28" stroke-width=".9"/>`; }
    for (let r = 24; r <= 210; r += 9) { let p = ''; for (let a = 0; a <= 6.3; a += .04) p += (a ? 'L' : 'M') + (640 + (r + 7 * Math.sin(9 * a + r * .2)) * Math.cos(a)).toFixed(1) + ' ' + (220 + (r + 7 * Math.sin(9 * a + r * .2)) * Math.sin(a)).toFixed(1); s += `<path d="${p}" fill="none" stroke="#3f6f5a" stroke-opacity=".3" stroke-width=".9"/>`; }
    return `<svg width="1000" height="${H}">` + s + '<text x="26" y="230" font-family="Georgia,serif" font-weight="900" font-size="190" fill="none" stroke="#3f6f5a" stroke-opacity=".45" stroke-width="2">1000</text><text x="974" y="426" text-anchor="end" font-family="Arial,sans-serif" font-size="15" font-weight="700" fill="#2c5a47" fill-opacity=".7">VZOR · NENÍ PLATIDLEM</text></svg>'.replace('y="426"', `y="${H - 14}"`);
  }
  function draw() {
    s.value = cur;
    const V = DATA.z[cur], W = 1000, H = k.kompakt ? 400 : 440; let x = 0, h = bg(H);
    D.O.forEach((o, i) => {
      const v = V[i]; if (!(v > 0)) return;
      const w = v / 1000 * W, c = CL[i], tc = lt(c) ? '#1c1c1c' : '#fff';
      h += `<g class="bar" data-i="${i}" data-t="${esc(popis(V, i))}"><title>${esc(o.n)}</title><rect x="${x}" y="0" width="${w}" height="${H}" fill="${c}" fill-opacity=".85" stroke="#fff" stroke-width="1.5"/>`;
      if (w >= 26) h += `<text transform="translate(${x + w / 2 + 5} ${H - 12}) rotate(-90)" font-size="${w > 44 ? 15 : 13}" fill="${tc}"><tspan font-weight="600">${hod(V, i)}</tspan> · ${esc(o.s)}</text>`;
      h += '</g>'; x += w;
    });
    const svg = svgEl(k, W, H); svg.innerHTML = h;
    ul.innerHTML = D.O.map((o, i) => V[i] > 0 ? `<li data-i="${i}"><i style="background:${CL[i]}"></i><span>${esc(o.s)}</span><b>${hod(V, i)}</b></li>` : '').join('');
    const on = i => {
      svg.classList.toggle('dim', i != null);
      svg.querySelectorAll('.bar').forEach(e => e.classList.toggle('on', e.dataset.i == i));
      ul.querySelectorAll('li').forEach(e => e.classList.toggle('on', e.dataset.i == i));
      k.info.innerHTML = i == null ? '&nbsp;' : esc(popis(V, i));
    };
    [...svg.querySelectorAll('.bar'), ...ul.querySelectorAll('li')].forEach(e => { e.onmouseenter = () => on(+e.dataset.i); e.onmouseleave = () => on(null); e.onclick = () => on(+e.dataset.i); });
    k.foot.innerHTML = D.zdroj + (real ? ` Šířka pruhu odpovídá podílu oblasti na skutečných výdajích, celkem ${mld(D.ex(+cur))} v běžných cenách.` : ' Šířka pruhu odpovídá podílu oblasti na skutečných výdajích. Vizualizace není platidlem.') +
      (D.isP(+cur) ? ` Rok ${cur} je neúplný (leden až ${MN[DATA.mes[cur] - 1]}), podíly nejsou srovnatelné s celými roky.` : '') +
      (+cur <= 2012 ? ' Do roku 2012 zahrnuje i dávky v sociálním zabezpečení, které se pak přestaly vykazovat.' : '');
  }
  const go = d => { const i = YRS.indexOf(cur) + d; if (i >= 0 && i < YRS.length) { cur = YRS[i]; draw(); } };
  function stop() { clearInterval(timer); timer = null; play.setAttribute('aria-pressed', 'false'); play.textContent = '▶'; }
  function start(loop) { play.setAttribute('aria-pressed', 'true'); play.textContent = '❚❚'; if (!loop && cur === YRS[YRS.length - 1]) { cur = YRS[0]; draw(); }
    timer = setInterval(() => { if (!loop && YRS.indexOf(cur) >= YRS.length - 1) return stop(); cur = YRS[(YRS.indexOf(cur) + 1) % YRS.length]; draw(); }, loop ? 1600 : 1300); }
  prev.onclick = () => { stop(); go(-1); }; next.onclick = () => { stop(); go(1); }; play.onclick = () => timer ? stop() : start(false);
  k.hint.textContent = real ? 'Jak číst: šířka pruhu je podíl oblasti na výdajích města, čísla jsou skutečně utracené miliardy korun. Spusťte přehrávání (▶) a sledujte, jak se rozdělení mění. Skokové změny kolem let 2012 a 2015 způsobila změna vykazování, ne skutečná změna výdajů.' : 'Jak číst: šířka pruhu je podíl oblasti na každých 1000 Kč výdajů. Spusťte přehrávání (▶) a sledujte, jak se pruhy mění. Skokové změny kolem let 2012 a 2015 způsobila změna vykazování, ne skutečná změna výdajů.';
  draw();
  if (Q.get('auto') === '1' && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) start(true);
};

R.zmena = function (k) {
  const { D, Q } = k, DATA = D.DATA;
  let f = +(Q.get('od') || D.FY), t = +(Q.get('do') || D.LY);
  if (!D.done.includes(f)) f = D.FY; if (!D.done.includes(t)) t = D.LY;
  k.hint.textContent = k.real ? 'Jak číst: pruh doprava znamená, že město na oblast utratilo víc peněz než ve výchozím roce, pruh doleva méně. Částky jsou v běžných cenách, část růstu tedy jde na vrub inflace.' : 'Jak číst: pruh doprava znamená, že oblast dostává z každé tisícikoruny víc než ve výchozím roce, pruh doleva méně. Jde o podíl na celku, ne o výši výdajů: oblast může dostávat menší podíl, i když se na ni utrácí víc korun.';
  function draw() {
    const rows = [];
    D.O.forEach((o, i) => {
      const gray = i === 19 || i === 20 || (i === 12 && ((f <= 2014) !== (t <= 2014)));
      if (k.real) {
        const a = DATA.sk[f][i] / 1e6, b = DATA.sk[t][i] / 1e6; if (a === 0 && b === 0) return;
        const d = b - a;
        return rows.push({ lab: o.s, v: d, gray, txt: sg(d, Math.abs(d) < 1 ? 2 : 1) + ' mld.', tip: `${o.n}: ${mld(a, 2)} → ${mld(b, 2)}${gray ? ' (změna vykazování)' : ''}` });
      }
      const a = DATA.z[f][i], b = DATA.z[t][i]; if (a === 0 && b === 0) return;
      const d = b - a;
      rows.push({ lab: o.s, v: d, gray, txt: (d > 0.5 ? '+' : d < -0.5 ? '−' : '') + k0(Math.abs(d)), tip: `${o.n}: ${cz(a)} Kč → ${cz(b)} Kč z každé tisícikoruny${gray ? ' (změna vykazování)' : ''}` });
    });
    rows.sort((x, y) => y.v - x.v);
    pruhy(k, rows, k.real ? { min: 0.3, levy: '← méně peněz', pravy: 'více peněz →' } : { min: 10, levy: '← menší podíl', pravy: 'větší podíl →' });
    k.foot.innerHTML = `${D.zdroj} ${k.real ? `Změna skutečných výdajů mezi roky ${f} a ${t} v běžných cenách, bez očištění o inflaci (to ukazuje záložka Po inflaci).` : `Změna je rozdíl v Kč z každých 1000 Kč skutečných výdajů mezi roky ${f} a ${t}.`} Šedé pruhy: změna vykazování, ne skutečná změna výdajů (dávky v sociálním zabezpečení do 2012, oddíl Ostatní činnosti mezi 2014 a 2015).`;
  }
  k.stav = () => `${f} až ${t}`;
  k.csv = () => k.real ? [['Oblast', `Výdaje ${f} (mld. Kč)`, `Výdaje ${t} (mld. Kč)`, 'Změna (mld. Kč)'], ...D.O.map((o, i) => [o.n, cislo(DATA.sk[f][i] / 1e6, 3), cislo(DATA.sk[t][i] / 1e6, 3), cislo((DATA.sk[t][i] - DATA.sk[f][i]) / 1e6, 3)])] : [['Oblast', `Kč z 1000 Kč v roce ${f}`, `Kč z 1000 Kč v roce ${t}`, 'Změna (Kč)'], ...D.O.map((o, i) => [o.n, cislo(DATA.z[f][i], 1), cislo(DATA.z[t][i], 1), cislo(DATA.z[t][i] - DATA.z[f][i], 1)])];
  rozsah(k, D.done, f, t, (a, b) => { f = a; t = b; draw(); });
  draw();
};

R.plan = function (k) {
  const { D, C, Q } = k, DATA = D.DATA;
  let o = Q.get('oblast') || '-1';
  sel(k, [['-1', 'Celkem (všechny oblasti)'], ...D.O.slice(0, 19).map((x, i) => [i, x.s])], o, v => { o = v; draw(); }, 'Oblast');
  legenda(k, [[C('plan'), 'Schválený rozpočet'], [C('acc'), 'Skutečně utraceno']]);
  const jm = () => o === '-1' ? 'všechny oblasti' : D.O[+o].s;
  k.stav = () => jm();
  k.csv = () => [['Rok', 'Oblast', 'Schválený rozpočet (mil. Kč)', 'Skutečnost (mil. Kč)', 'Plnění (%)'], ...D.Y.map(y => {
    const a = (o === '-1' ? sum(DATA.sch[y]) : DATA.sch[y][+o]) / 1000, b = (o === '-1' ? sum(DATA.sk[y]) : DATA.sk[y][+o]) / 1000;
    return [D.obd(y), jm(), cislo(a, 1), cislo(b, 1), a > 0 ? cislo(b / a * 100, 1) : ''];
  })];
  k.hint.textContent = 'Jak číst: světlý sloupec je schválený rozpočet na začátku roku, tmavý to, co se skutečně utratilo. Procenta pod roky říkají, kolik z plánu se utratilo. Během roku se rozpočet mění rozpočtovými opatřeními, proto může skutečnost plán i převýšit.';
  function draw() {
    const Y = D.Y, val = (m, y) => o === '-1' ? sum(m[y]) : m[y][+o], W = 1000, H = 420, L = 64, Rr = 10, T = 20, B = 60, pw = W - L - Rr, ph = H - T - B;
    const a = Y.map(y => val(DATA.sch, y) / 1000), b = Y.map(y => val(DATA.sk, y) / 1000);
    const top = Math.max(1, ...a, ...b) * 1.05, st = nice(top / 5), mx = Math.ceil(top / st) * st, big = mx >= 2000, div = big ? 1000 : 1, unit = big ? 'mld.' : 'mil.';
    let s = osaY(C, L, W - Rr, T, ph, 0, mx, st, v => cz(v / div, v / div < 10 && v ? 1 : 0) + ' ' + unit);
    const gw = pw / Y.length, bw = gw * .36;
    Y.forEach((y, i) => {
      const x = L + i * gw, ha = a[i] / mx * ph, hb = b[i] / mx * ph, part = D.isP(y), pct = a[i] > 0 && b[i] > 0 ? Math.round(b[i] / a[i] * 100) + ' %' : '–';
      const tip = `${D.obd(y)}: schváleno ${cz(a[i] / div, 2)} ${unit} Kč, utraceno ${cz(b[i] / div, 2)} ${unit} Kč (${pct})${part ? ', rok ještě neskončil' : ''}`;
      s += `<g class="bar" data-t="${esc(tip)}"><title>${y}</title><rect x="${x}" y="${T}" width="${gw}" height="${ph + 40}" fill="${C('bg')}" fill-opacity="0"/>
<rect x="${x + gw * .12}" y="${T + ph - ha}" width="${bw}" height="${ha}" fill="${C('plan')}"/><rect x="${x + gw * .12 + bw + 2}" y="${T + ph - hb}" width="${bw}" height="${hb}" fill="${C('acc')}" ${part ? 'fill-opacity=".55"' : ''}/>
<text x="${x + gw / 2}" y="${T + ph + 16}" text-anchor="middle" font-size="12" fill="${C('mut')}">${y}${part ? '*' : ''}</text><text x="${x + gw / 2}" y="${T + ph + 34}" text-anchor="middle" font-size="12" font-weight="600" fill="${C('fg')}">${pct}</text></g>`;
    });
    s += `<text x="${L - 8}" y="${T + ph + 34}" text-anchor="end" font-size="11" fill="${C('mut')}">plnění</text><line x1="${L}" x2="${W - Rr}" y1="${T + ph}" y2="${T + ph}" stroke="${C('axis')}"/>`;
    const svg = svgEl(k, W, H); svg.innerHTML = s; hover(k, svg);
    k.foot.innerHTML = D.zdroj + ' Plnění = skutečnost jako procento schváleného rozpočtu.' + (D.PY ? ` * Rok ${D.PY} je neúplný (leden až ${MN[DATA.mes[D.PY] - 1]}).` : '');
  }
  draw();
};

function vyvoj(k, abs) {
  const { D, Q } = k, DATA = D.DATA, Y = D.done;
  const gv = (y, i) => abs ? DATA.sk[y][i] / 1e6 : DATA.z[y][i], fm = v => abs ? mld(v, 2) : k0(v);
  let on = (Q.get('oblasti') || '0,1,4,5,6').split(',').map(Number).filter((i, j, a) => i >= 0 && i < 19 && a.indexOf(i) === j);
  const row = document.createElement('div'); row.className = 'chipy'; k.ctl.appendChild(row);
  function chips() {
    row.innerHTML = '';
    D.O.slice(0, 19).forEach((o, i) => {
      const b = document.createElement('button'); b.className = 'chip'; b.style.setProperty('--c', CL[i]);
      b.innerHTML = `<i></i>${esc(o.s)}`; b.setAttribute('aria-pressed', on.includes(i));
      b.onclick = () => { const j = on.indexOf(i); if (j >= 0) on.splice(j, 1); else on.push(i); chips(); draw(); };
      row.appendChild(b);
    });
  }
  function draw() {
    cary(k, Y, on.map(i => ({ name: D.O[i].s, tipn: D.O[i].n, c: CL[i], v: Y.map(y => gv(y, i)), fmt: fm })).map(s => ({ ...s, tip: s.tipn + ': ' + Y.map((y, j) => y + ' ' + fm(s.v[j])).join(' · ') })),
      { osa: v => abs ? cz(v, v < 10 && v ? 1 : 0) + ' mld.' : Math.round(v) + ' Kč', min: abs ? 0.1 : 10,
        roky: on.length ? (y => `${y}: ` + on.map(i => `${D.O[i].s} ${fm(gv(y, i))}`).join(' · ')) : null });
  }
  k.hint.textContent = (abs ? 'Jak číst: čáry ukazují skutečnou výši výdajů v miliardách korun (v běžných cenách, bez očištění o inflaci).' : 'Jak číst: čáry ukazují, kolik korun z každé tisícikoruny výdajů šlo na vybranou oblast.') + ' Oblasti přidáte nebo uberete kliknutím na štítky nahoře, po najetí na rok se zobrazí hodnoty vybraných oblastí.';
  k.foot.innerHTML = D.zdroj + ' ' + (abs ? 'Skutečné výdaje v běžných cenách.' : 'Kč z každých 1000 Kč skutečných výdajů.') + (D.PY ? ` Neúplný rok ${D.PY} v grafu není.` : '') + ' Oddíl Ostatní činnosti mění vykazování mezi 2014 a 2015.';
  k.stav = () => '';
  k.csv = () => [['Rok', ...D.O.slice(0, 19).map(o => o.n + (abs ? ' (mld. Kč)' : ' (Kč z 1000 Kč)'))], ...Y.map(y => [y, ...D.O.slice(0, 19).map((o, i) => cislo(gv(y, i), abs ? 3 : 1))])];
  chips(); draw();
}
R.vyvoj = k => vyvoj(k, false);
R.vydaje = k => vyvoj(k, true);

function bezDat(k, t = 'Příjmy zatím nejsou v datech.') { const s = svgEl(k, 1000, 120); s.innerHTML = `<text x="500" y="60" text-anchor="middle" font-size="16" fill="${k.C('mut')}">${t}</text>`; }

R.prijmy = function (k) {
  const { D, C } = k, Y = D.done.filter(y => D.inc(y) != null);
  if (!Y.length) return bezDat(k);
  const inc = Y.map(D.inc), ex = Y.map(D.ex);
  k.csv = () => [['Rok', 'Příjmy (mld. Kč)', 'Výdaje (mld. Kč)', 'Saldo (mld. Kč)'], ...D.Y.filter(y => D.inc(y) != null).map(y => [D.obd(y), cislo(D.inc(y), 3), cislo(D.ex(y), 3), cislo(D.inc(y) - D.ex(y), 3)])];
  cary(k, Y, [{ name: 'Příjmy', c: C('plus'), v: inc, fmt: mld }, { name: 'Výdaje', c: C('minus'), v: ex, fmt: mld }], {
    osa: v => cz(v, 0) + ' mld.', min: 1, R: 160,
    roky: (y, j) => { const d = inc[j] - ex[j]; return `${y}: příjmy ${mld(inc[j])}, výdaje ${mld(ex[j])}, ${d >= 0 ? 'přebytek' : 'schodek'} ${mld(Math.abs(d))}`; }
  });
  k.hint.textContent = 'Jak číst: zelená čára jsou příjmy, oranžová výdaje. Kde je oranžová nad zelenou, město utratilo víc, než vybralo. Po najetí na rok se zobrazí přesné hodnoty.';
  k.foot.innerHTML = D.zdroj + ' Skutečné příjmy (třídy 1–4) a výdaje (třídy 5 a 6) po konsolidaci, v běžných cenách. Rozdíl se kryje financováním (úvěry, peníze z minulých let).' + (D.PY ? ` Neúplný rok ${D.PY} v grafu není.` : '');
};

R.cashflow = function (k) {
  const { D, C } = k, Y = D.done.filter(y => D.inc(y) != null);
  if (!Y.length) return bezDat(k);
  const W = 1000, H = 420, L = 64, Rr = 20, T = 24, B = 40, pw = W - L - Rr, ph = H - T - B, n = Y.length, bw = pw / n;
  k.csv = () => [['Rok', 'Příjmy (mld. Kč)', 'Výdaje (mld. Kč)', 'Saldo (mld. Kč)'], ...D.Y.filter(y => D.inc(y) != null).map(y => [D.obd(y), cislo(D.inc(y), 3), cislo(D.ex(y), 3), cislo(D.inc(y) - D.ex(y), 3)])];
  const inc = Y.map(D.inc), ex = Y.map(D.ex), d = Y.map((y, j) => inc[j] - ex[j]); let c = 0; const cum = d.map(v => c += v);
  const st = nice(Math.max(...d.map(Math.abs), .1) * 2 / 5), lo = Math.min(0, Math.floor(Math.min(...d) * 1.1 / st)) * st, hi = Math.max(0, Math.ceil(Math.max(...d) * 1.1 / st)) * st;
  const YY = v => T + (hi - v) / (hi - lo) * ph;
  let s = osaY(C, L, W - Rr, T, ph, lo, hi, st, v => sg(v) + ' mld.');
  Y.forEach((y, j) => {
    const x = L + j * bw, v = d[j], y0 = YY(0), y1 = YY(v), col = v >= 0 ? C('plus') : C('minus');
    s += `<g class="bar" data-t="${y}: příjmy ${mld(inc[j])}, výdaje ${mld(ex[j])}, ${v >= 0 ? 'přebytek' : 'schodek'} ${mld(Math.abs(v))} · součet salda od ${Y[0]}: ${sg(cum[j])} mld. Kč"><rect x="${x}" y="${T}" width="${bw}" height="${ph}" fill="${C('bg')}" fill-opacity="0"/>
<rect x="${x + bw * .18}" y="${Math.min(y0, y1)}" width="${bw * .64}" height="${Math.max(Math.abs(y1 - y0), 1)}" rx="2" fill="${col}"/><text x="${x + bw / 2}" y="${v >= 0 ? y1 - 6 : y1 + 15}" text-anchor="middle" font-size="12" font-weight="600" fill="${C('fg')}">${sg(v)}</text></g>
<text x="${x + bw / 2}" y="${H - 14}" text-anchor="middle" font-size="12" fill="${C('mut')}">${y}</text>`;
  });
  const svg = svgEl(k, W, H); svg.innerHTML = s; hover(k, svg);
  k.hint.textContent = 'Jak číst: zelený sloupec znamená, že město za rok vybralo víc, než utratilo (přebytek), oranžový, že utratilo víc, než vybralo (schodek). Po najetí na rok se zobrazí příjmy, výdaje a součet salda od prvního roku.';
  k.foot.innerHTML = `${D.zdroj} Skutečné příjmy (třídy 1–4) minus skutečné výdaje (třídy 5 a 6) po konsolidaci, v běžných cenách. Saldo nezahrnuje financování (třída 8), tedy úvěry, jejich splátky a změny stavu na účtech. Součet salda za roky ${Y[0]}–${Y[n - 1]}: ${sg(cum[n - 1])} mld. Kč.` + (D.PY ? ` Neúplný rok ${D.PY} v grafu není.` : '');
};

R.inflace = function (k) {
  const { D, C } = k;
  if (!D.B) return bezDat(k, 'Chybí údaje o inflaci (data/inflace.csv).');
  const Y = D.done.filter(y => y <= D.B), nom = Y.map(D.ex), real = Y.map(y => D.ex(y) * D.F(y));
  legenda(k, [[C('nom'), 'v běžných cenách', 1], [C('fg'), `v cenách roku ${D.B}`, 1]]);
  k.csv = () => [['Rok', 'Inflace (%)', 'Výdaje v běžných cenách (mld. Kč)', `Výdaje v cenách roku ${D.B} (mld. Kč)`], ...Y.map((y, j) => [y, cislo(D.DATA.infl[y], 1), cislo(nom[j], 3), cislo(real[j], 3)])];
  cary(k, Y, [{ name: 'běžné ceny', c: C('nom'), v: nom, fmt: mld, w: 2.5, r: 3.5 }, { name: `ceny ${D.B}`, c: C('fg'), v: real, fmt: mld }], {
    osa: v => cz(v, 0) + ' mld.', min: 1, R: 160,
    roky: (y, j) => `${y}: ${mld(nom[j])} v běžných cenách, ${mld(real[j])} v cenách roku ${D.B}`
  });
  const i = Y.indexOf(Math.max(D.FY, D.B - 7)), r1 = (nom.at(-1) / nom[i] - 1) * 100, r2 = (real.at(-1) / real[i] - 1) * 100;
  k.hint.textContent = `Jak číst: šedá čára jsou výdaje tak, jak je město zaplatilo, černá totéž přepočtené na dnešní ceny. Mezi lety ${Y[i]} a ${D.B} vzrostly výdaje o ${Math.round(r1)} %, po očištění o inflaci o ${Math.round(r2)} %.`;
  k.foot.innerHTML = `${D.zdroj} Přepočet průměrnou roční mírou inflace ČSÚ (index spotřebitelských cen). Obecná inflace není inflací nákladů města: stavební práce, energie nebo mzdy zdražovaly jinak.`;
};

R.rust = function (k) {
  const { D, Q } = k, DATA = D.DATA;
  if (!D.B) return bezDat(k, 'Chybí údaje o inflaci (data/inflace.csv).');
  const ys = D.done.filter(y => y <= D.B);
  let f = +(Q.get('od') || 2015), t = +(Q.get('do') || D.B);
  if (!ys.includes(f)) f = ys[0]; if (!ys.includes(t)) t = D.B;
  k.hint.textContent = 'Jak číst: pruh doprava znamená, že na oblast šlo po očištění o inflaci víc peněz než ve výchozím roce, pruh doleva méně. Výdaje zahrnují i jednorázové investice, takže výsledek ovlivní, zda byl ve výchozím nebo konečném roce velký projekt.';
  function draw() {
    const rows = [];
    D.O.forEach((o, i) => {
      if (i >= 19) return;
      const a = DATA.sk[f][i] * D.F(f) / 1e6, b = DATA.sk[t][i] * D.F(t) / 1e6;
      if (a < 0.01 || b <= 0) return;
      const v = (b / a - 1) * 100, gray = i === 12 && ((f <= 2014) !== (t <= 2014));
      rows.push({ lab: o.s, v, gray, txt: sg(v, 0) + ' %', tip: `${o.n}: ${mld(a, 2)} → ${mld(b, 2)} v cenách roku ${D.B}${gray ? ' (změna vykazování)' : ''}` });
    });
    rows.sort((x, y) => y.v - x.v);
    pruhy(k, rows, { min: 20, levy: '← reálně méně', pravy: 'reálně více →' });
    k.foot.innerHTML = `${D.zdroj} Skutečné výdaje let ${f} a ${t} přepočtené do cen roku ${D.B} průměrnou roční inflací ČSÚ. Nejsou zahrnuty oblasti s nulovými výdaji v jednom z let.`;
  }
  k.stav = () => `${f} až ${t}`;
  k.csv = () => [['Oblast', `Výdaje ${f} v cenách roku ${D.B} (mld. Kč)`, `Výdaje ${t} v cenách roku ${D.B} (mld. Kč)`, 'Reálná změna (%)'], ...D.O.slice(0, 19).map((o, i) => {
    const a = DATA.sk[f][i] * D.F(f) / 1e6, b = DATA.sk[t][i] * D.F(t) / 1e6; return [o.n, cislo(a, 3), cislo(b, 3), a > 0.01 ? cislo((b / a - 1) * 100, 1) : ''];
  })];
  rozsah(k, ys, f, t, (a, b) => { f = a; t = b; draw(); });
  draw();
};

/* ---------- dashboard: klíčová čísla nahoře a grafy v záložkách, vše v jednom iframu ---------- */
const ZALOZKY = [
  { id: 'penize', nazev: 'Na co jdou peníze', p: [['bankovka', 'Rozdělení v roce'], ['zmena', 'Změna mezi roky']], tisic: 1 },
  { id: 'oblasti', nazev: 'Vývoj oblastí', p: [['vydaje', '']], tisic: 1 },
  { id: 'hospodareni', nazev: 'Příjmy a výdaje', p: [['prijmy', 'Příjmy a výdaje'], ['cashflow', 'Přebytek a schodek']] },
  { id: 'plan', nazev: 'Plán a skutečnost', p: [['plan', '']] },
  { id: 'inflace', nazev: 'Po inflaci', p: [['inflace', 'Celkové výdaje'], ['rust', 'Podle oblastí']] },
];
/* staré kotvy kapitol z dřívější podoby přehledu */
const KOTVY = { 'k-prehled': 'bankovka', 'k-hospodareni': 'prijmy', 'k-oblasti': 'bankovka', 'k-inflace': 'inflace', prehled: 'bankovka', vyvoj: 'vydaje' };

function cisla(D, C) {
  const DATA = D.DATA, dl = (c, t, v, sm) => `<div style="--c:${c}"><span>${t}</span><b>${v}</b><small>${sm}</small></div>`;
  const y = D.PY || D.LY, i = D.inc(y), e = D.ex(y), s = i - e, pr = (a, b) => b ? `${Math.round(a / b * 100)} % rozpočtu` : '';
  const l = D.LY, sl = D.inc(l) - D.ex(l);
  let h = dl(C('plus'), `Příjmy ${y}`, mld(i), pr(i, D.incS(y))) + dl(C('minus'), `Výdaje ${y}`, mld(e), pr(e, D.exS(y))) +
    dl(s >= 0 ? C('plus') : C('minus'), `${s >= 0 ? 'Přebytek' : 'Schodek'} ${y}`, mld(Math.abs(s)), D.PY ? `leden až ${MN[DATA.mes[y] - 1]}` : 'celý rok');
  if (D.PY) h += dl(sl >= 0 ? C('plus') : C('minus'), `${sl >= 0 ? 'Přebytek' : 'Schodek'} ${l}`, mld(Math.abs(sl)), `příjmy ${cz(D.inc(l))} · výdaje ${cz(D.ex(l))}`);
  const rz = DATA.rozvaha;
  if (rz) {
    const [ry, rm] = rz.obdobi.split('-').map(Number), kd = new Date(ry, rm, 0).toLocaleDateString('cs-CZ');
    h += dl(C('acc'), 'Majetek', mld(rz.majetek / 1e6, 0), 'k ' + kd) + dl(C('minus'), 'Dluh', mld(rz.dluh / 1e6), 'k ' + kd);
  }
  return h;
}

function dashboard(el, Q, D, o = {}) {
  const C = barva(), Qk = new URLSearchParams(); if (Q.get('tema')) Qk.set('tema', Q.get('tema'));
  /* přepínač „na 1000 Kč“: výchozí je přepočet na každou tisícikorunu, odškrtnutím se ukážou skutečné částky v miliardách */
  let tisic = Q.get('mira') !== 'kc' && location.hash !== '#vydaje';
  el.classList.add('dash');
  el.innerHTML = `<div class="dl dl-mala" aria-label="Klíčová čísla">${cisla(D, C)}</div>
<div class="zalozky" role="tablist" aria-label="Grafy">${ZALOZKY.map(z => `<button type="button" role="tab" id="z-${z.id}" data-z="${z.id}" aria-selected="false">${z.nazev}</button>`).join('')}</div>
<section class="panel" role="tabpanel"></section>
<p class="dash-pata">Data: <a href="https://monitor.statnipokladna.gov.cz/ucetni-jednotka/44992785" target="_blank" rel="noopener">MONITOR Státní pokladny</a>, do ${D.konec}, aktualizace každý týden.
 Všechna data: <button type="button" data-v="oblasti">výdaje podle oblastí (CSV)</button> · <button type="button" data-v="celkem">příjmy, výdaje a inflace po letech (CSV)</button> · <a href="${new URL('data.json', location.href).href}" download="brno-rozpocet.json">JSON</a>${o.odkaz ? ` · <a href="${o.odkaz}" target="_blank" rel="noopener">otevřít v plné velikosti ↗</a>` : ''}</p>`;
  const panel = el.querySelector('.panel'), tabs = [...el.querySelectorAll('[role=tab]')];
  el.querySelectorAll('[data-v]').forEach(b => b.onclick = () => ulozit(vseCsv(D)[b.dataset.v], `brno-rozpocet-${b.dataset.v}.csv`, 'text/csv;charset=utf-8'));
  const najdi = g => ZALOZKY.find(z => z.p.some(p => p[0] === g));
  function ukaz(g, fokus) {
    const z = najdi(g) || ZALOZKY[0]; if (!najdi(g)) g = z.p[0][0];
    tabs.forEach(t => { const on = t.dataset.z === z.id; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; if (on && fokus) t.focus(); });
    panel.setAttribute('aria-labelledby', 'z-' + z.id);
    panel.innerHTML = ''; const sec = document.createElement('div'); panel.appendChild(sec);
    if (z.tisic) Qk.set('mira', tisic ? 'tisic' : 'kc'); else Qk.delete('mira');
    const k = karta(sec, z.tisic && g === 'vydaje' && tisic ? 'vyvoj' : g, Qk, D, { kompakt: true });
    if (z.tisic) {
      const l = document.createElement('label'); l.className = 'prep';
      l.innerHTML = `<input type="checkbox" ${tisic ? 'checked' : ''}> Přepočíst na 1000 Kč`;
      l.querySelector('input').onchange = e => { tisic = e.target.checked; ukaz(g); };
      k.ctl.prepend(l);
    }
    if (z.p.length > 1) {
      const seg = document.createElement('div'); seg.className = 'seg'; seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Pohled');
      z.p.forEach(([id, t]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', id === g); b.onclick = () => ukaz(id); seg.appendChild(b); });
      k.ctl.prepend(seg);
    }
    if (o.hash !== false) history.replaceState(null, '', '#' + k.el.dataset.graf);
  }
  tabs.forEach((t, i) => {
    t.onclick = () => ukaz(ZALOZKY[i].p[0][0]);
    t.onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); ukaz(ZALOZKY[(i + d + tabs.length) % tabs.length].p[0][0], true); } };
  });
  const zHash = () => { const h = decodeURIComponent(location.hash.slice(1)); if (h === 'vyvoj') tisic = true; if (h === 'vydaje') tisic = false; return KOTVY[h] || (GRAFY[h] ? h : null); };
  window.addEventListener('hashchange', () => { const g = zHash(); if (g && g !== panel.querySelector('.karta')?.dataset.graf) ukaz(g); });
  ukaz(zHash() || Q.get('graf') || 'bankovka');
}

window.Rozpocet = {
  GRAFY, priprav, karta, dashboard, ZALOZKY, CL, VYSKA_DASH: 980,
  nacti: (cesta = 'data.json') => fetch(cesta, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(priprav),
  tema: Q => { const t = Q.get('tema'); document.documentElement.dataset.tema = t === 'tmave' ? 'tmave' : t === 'auto' ? 'auto' : 'svetle'; }
};
})();
