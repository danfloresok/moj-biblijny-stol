'use strict';
(function () {
  const CFG = window.MBS_CFG || { voz: false };
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ł/g, 'l').replace(/\s+/g, ' ').trim();
  const rdzen = (w) => (w.length > 3 ? w.replace(/[aeiouy]$/, '') : w);
  const odm = (n, a, b, c) => (n === 1 ? a : n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14) ? b : c);
  const cyt = (ref, v) => (/^por\./.test(ref) ? esc(v) : `„${esc(v)}”`);
  const pad = (n) => (n < 10 ? '0' : '') + n;
  const iso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
  const diff = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
  const hoy = () => iso(new Date());
  const fecha = (s, opt) => parse(s).toLocaleDateString('pl-PL', opt || { weekday: 'long', day: 'numeric', month: 'long' });
  const num = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
  const CHECK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  const S = {
    get(k, d) { try { const v = localStorage.getItem('mbstol.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('mbstol.' + k, JSON.stringify(v)); } catch (e) { toast('Nie udało się zapisać'); } },
  };
  let D = null;
  let R = {};
  let diaVista = null;
  let fechaSeg = null;
  let semanaVista = null;
  let filtroRec = { q: '', cap: 'todas' };
  let deferredPrompt = null;

  function toast(t) {
    const el = $('#toast'); el.textContent = t; el.classList.add('on');
    clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 1800);
  }

  const inicio = () => S.get('inicio', null);
  const diaDe = (f) => diff(inicio(), f) + 1;
  const fechaDe = (d) => addDays(inicio(), d - 1);
  const comidas = () => S.get('comidas', {});
  const cumplido = (d) => { const c = comidas()['d' + d] || {}; return !!(c.des && c.alm && c.cen); };
  const registros = () => S.get('seguimiento', {});

  let vozBtn = () => '';
  let vozAjustes = () => '';
  const SAY = {}; let sayN = 0;
  const ICO_VOZ = '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z M16 8.5a5 5 0 0 1 0 7 M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  
  const Voz = {
    ok: 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window,
    voz: null, btn: null,
    elegir() {
      if (!this.ok) return null;
      const vs = speechSynthesis.getVoices();
      const pref = ['pl-PL', 'pl'];
      const mujer = /zosia|zofia|paulina|agnieszka|ewa|maja|female|kobieta/i;
      for (const p of pref) {
        const del = vs.filter((x) => x.lang && x.lang.replace('_', '-').toLowerCase() === p.toLowerCase());
        const v = del.find((x) => mujer.test(x.name)) || del[0];
        if (v) return (this.voz = v);
      }
      return (this.voz = vs.find((x) => x.lang && x.lang.toLowerCase().startsWith('pl')) || null);
    },
    partes(t) {
      const out = []; let cur = '';
      String(t).split(/(?<=[.!?;:”])\s+/).forEach((f) => {
        if ((cur + ' ' + f).length > 180 && cur) { out.push(cur); cur = f; } else cur = cur ? cur + ' ' + f : f;
      });
      if (cur) out.push(cur);
      return out;
    },
    hablar(t, btn) {
      if (!this.ok) { toast('Twój telefon nie obsługuje czytania na głos'); return; }
      const mismo = this.btn === btn && speechSynthesis.speaking;
      this.parar();
      if (mismo) return;
      this.elegir();
      this.btn = btn; if (btn) { btn.classList.add('on'); btn.querySelector('span').textContent = 'Zatrzymaj'; }
      const ps = this.partes(t);
      ps.forEach((p, i) => {
        const u = new SpeechSynthesisUtterance(p);
        if (this.voz) u.voice = this.voz;
        u.lang = this.voz ? this.voz.lang : 'pl-PL';
        u.rate = S.get('vel', 0.9);
        u.onerror = (e) => { if (e.error !== 'interrupted' && e.error !== 'canceled') toast('W tej przeglądarce nie udało się czytać na głos'); this.fin(); };
        if (i === ps.length - 1) u.onend = () => this.fin();
        speechSynthesis.speak(u);
      });
    },
    fin() { if (this.btn) { this.btn.classList.remove('on'); const s = this.btn.querySelector('span'); if (s) s.textContent = this.btn.dataset.lbl; } this.btn = null; },
    parar() { if (this.ok) speechSynthesis.cancel(); this.fin(); },
  };
  if (Voz.ok) { Voz.elegir(); speechSynthesis.onvoiceschanged = () => Voz.elegir(); }
  vozBtn = (texto, lbl) => {
    if (!Voz.ok) return '';
    const id = 's' + (++sayN); SAY[id] = texto; lbl = lbl || 'Przeczytaj na głos';
    return `<button class="leer" data-act="leer" data-say="${id}" data-lbl="${esc(lbl)}">${ICO_VOZ}<span>${esc(lbl)}</span></button>`;
  };
  vozAjustes = () => {
    if (!Voz.ok) return '<div class="card"><h3>Czytanie na głos</h3><p>Ta przeglądarka nie obsługuje czytania na głos. Spróbuj w aktualnej wersji Safari lub Chrome.</p></div>';
    const v = Voz.elegir();
    return `<div class="card"><h3>Czytanie na głos</h3>
      <p class="sub" style="margin:0">Głos: ${v ? esc(v.name + ' (' + v.lang + ')') : 'polski głos Twojego telefonu'}</p>
      <label class="campo" for="vel">Tempo: <span id="vel-v">${num(S.get('vel', 0.9))}</span>×</label>
      <input type="range" id="vel" min="0.6" max="1.3" step="0.05" value="${S.get('vel', 0.9)}">
      <div class="fila" style="justify-content:space-between;font-family:var(--sans);font-size:14px;color:#6d5a45"><span>Wolniej</span><span>Szybciej</span></div>
      ${vozBtn('Oto dzień, który Pan uczynił: radujmy się zeń i weselmy! ' + leerRef('Ps 118,24') + '.', 'Wypróbuj głos')}</div>`;
  };
  
  const parar = () => {  Voz.parar();  };
  const KSIEGI = { Rdz: 'Księga Rodzaju', Wj: 'Księga Wyjścia', 'Kpł': 'Księga Kapłańska', Lb: 'Księga Liczb', Pwt: 'Księga Powtórzonego Prawa',
    Joz: 'Księga Jozuego', Sdz: 'Księga Sędziów', Rt: 'Księga Rut', '1 Sm': 'Pierwsza Księga Samuela', '2 Sm': 'Druga Księga Samuela',
    '1 Krl': 'Pierwsza Księga Królewska', '2 Krl': 'Druga Księga Królewska', Ps: 'Psalm', Prz: 'Księga Przysłów', Koh: 'Księga Koheleta',
    Pnp: 'Pieśń nad Pieśniami', Iz: 'Księga Izajasza', Lm: 'Lamentacje', Ez: 'Księga Ezechiela', Dn: 'Księga Daniela', Mi: 'Księga Micheasza',
    Mt: 'Ewangelia według świętego Mateusza', Mk: 'Ewangelia według świętego Marka', 'Łk': 'Ewangelia według świętego Łukasza', J: 'Ewangelia według świętego Jana',
    Dz: 'Dzieje Apostolskie', Rz: 'List do Rzymian', '1 Kor': 'Pierwszy List do Koryntian', '2 Kor': 'Drugi List do Koryntian', Ga: 'List do Galatów',
    Ef: 'List do Efezjan', Flp: 'List do Filipian', Kol: 'List do Kolosan', '1 Tes': 'Pierwszy List do Tesaloniczan', '3 J': 'Trzeci List świętego Jana',
    Ap: 'Apokalipsa świętego Jana' };
  const leerRef = (ref) => {
    const m = /^(por\.\s)?((?:\d\s)?[A-ZŁ][a-zł]*)\s(\d+)(?:,(\d+)(?:[-–](\d+))?)?$/.exec(ref);
    if (!m) return ref;
    const cap = m[2] === 'Ps' ? ' ' + m[3] : (m[4] ? ', rozdział ' : ', werset ') + m[3];
    return (m[1] ? 'Porównaj: ' : '') + (KSIEGI[m[2]] || m[2]) + cap + (m[5] ? `, wersety od ${m[4]} do ${m[5]}` : m[4] ? ', werset ' + m[4] : '');
  };

  const UA = navigator.userAgent || '';
  const esIOS = /iPhone|iPad|iPod/i.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const esAndroid = /Android/i.test(UA);
  const instalada = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  function appInterna() {
    const pruebas = [[/FBAN|FBAV|FB_IAB|FBIOS|FB4A|MessengerForiOS/i, 'aplikacji Facebook'], [/Instagram/i, 'aplikacji Instagram'], [/WhatsApp/i, 'aplikacji WhatsApp'],
      [/GSA\/|Gmail|com\.google\.android\.gm/i, 'aplikacji Gmail lub Google'], [/Line\/|TikTok|musical_ly|BytedanceWebview|Snapchat|Twitter|Pinterest/i, 'innej aplikacji']];
    for (const [re, n] of pruebas) if (re.test(UA)) return n;
    if (esAndroid && /; wv\)/.test(UA)) return 'innej aplikacji';
    if (esIOS && !/Safari\//.test(UA) && !/CriOS|FxiOS|EdgiOS/.test(UA)) return 'innej aplikacji';
    return null;
  }
  const INAPP = appInterna();
  const NAV = esIOS ? 'Safari' : 'Chrome';

  function copiarEnlace() {
    const url = location.href.split('#')[0];
    const ok = () => toast('Link skopiowany ✓');
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(url).then(ok, () => copiaVieja(url, ok));
    else copiaVieja(url, ok);
  }
  function copiaVieja(url, ok) {
    const ta = document.createElement('textarea'); ta.value = url; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.top = '-100px';
    document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, 9999);
    let r = false; try { r = document.execCommand('copy'); } catch (e) { /* nada */ }
    document.body.removeChild(ta);
    if (r) ok(); else window.prompt('Skopiuj ten link:', url);
  }
  function abrirEnChrome() {
    const u = new URL(location.href);
    location.href = 'intent://' + u.host + u.pathname + u.search + '#Intent;scheme=' + u.protocol.replace(':', '') + ';package=com.android.chrome;end';
  }
  function avisoInterno() {
    const el = $('#aviso-inapp');
    if (!INAPP || instalada()) { el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = `<div class="in"><h2>Aby zainstalować aplikację, otwórz ten link w ${NAV}</h2>
      <p>Link otworzył się wewnątrz <b>${esc(INAPP)}</b>. Stąd <b>nie da się jej zainstalować</b>.</p>
      <ol><li>Dotknij trzech kropek <b>${esIOS ? '•••' : '⋮'}</b> (na górze lub na dole).</li>
      <li>Wybierz <b>„Otwórz w ${esIOS ? 'Safari' : 'Chrome'}”</b> albo <b>„Otwórz w przeglądarce”</b>.</li>
      <li>Jeśli nie widzisz tej opcji, skopiuj link i wklej go w ${NAV}.</li></ol>
      <div class="fila"><button class="btn oro" data-act="copiar">Skopiuj link</button>
      ${esAndroid ? '<button class="btn sec" data-act="chrome">Otwórz w Chrome</button>' : ''}
      <a class="btn sec" href="#/instalar">Zobacz jak</a></div></div>`;
  }
  function botonInstalar() { $('#btn-instalar').hidden = instalada(); }

  const V = {};

  function recLink(n, extra) {
    const r = R[n]; if (!r) return '';
    return `<a class="rec" href="#/receta/${n}"><span class="rn">${n}</span><span>${esc(r.t)}<small>${esc(extra || r.tiempo)}</small></span></a>`;
  }
  const aRec = (n) => (R[n] ? `<a href="#/receta/${n}">${n}</a>` : n);
  const linkRecetas = (t) => esc(t).replace(/przepis[a-ząćęłńóśźż]*(?:(?:\s|\s?[,–-]\s?|\s(?:i|oraz|lub|albo|do)\s)\d+)+/gi, (m) => m.replace(/\d+/g, aRec))
    .replace(/\((\d+)\)/g, (m, n) => `(${aRec(n)})`);
  const avisoMed = '<p class="aviso-med">„Mój Biblijny Stół” to przewodnik kulinarny i duchowy. Nie zastępuje lekarza ani przepisanych leków; w razie jakichkolwiek objawów skonsultuj się ze specjalistą.</p>';

  V.hoy = function () {
    if (!inicio()) {
      return `<h1 class="t">Witaj przy swoim stole</h1>
      <p class="sub">Biblijny plan na 30 dni w Twoim telefonie. Proste, domowe jedzenie.</p>
      <blockquote class="vs">„Oczy wszystkich oczekują Ciebie, Ty zaś dajesz im pokarm we właściwym czasie.”<cite>Ps 145,15</cite></blockquote>
      <div class="card"><h3>Kiedy zaczynasz?</h3>
        <p>Wybierz datę swojego Dnia 1. Możesz ją później zmienić w Ustawieniach.</p>
        <label class="campo" for="f-ini">Data rozpoczęcia</label>
        <input type="date" id="f-ini" value="${hoy()}">
        <div style="margin-top:14px"><button class="btn full" data-act="empezar">Zaczynam mój plan</button></div></div>
      <div class="card"><h3>Co tu znajdziesz</h3>
        <p>Na każdy dzień: śniadanie, obiad i kolacja z przepisami, gorzkie zioło dnia (Wj 12,8) i werset. Każdego wieczoru zaznacz, jak się czułaś, i śledź swoje zapiski.</p></div>
      ${avisoMed}`;
    }
    const dHoy = diaDe(hoy());
    if (diaVista == null) diaVista = Math.min(30, Math.max(1, dHoy));
    const d = diaVista, P = D.plan[d - 1], c = comidas()['d' + d] || {};
    const f = fechaDe(d);
    let banner = '';
    if (dHoy < 1) banner = `<div class="banner">Początek Twojego planu: <b>${esc(fecha(inicio()))}</b> (za ${1 - dHoy} ${odm(1 - dHoy, 'dzień', 'dni', 'dni')}). Tymczasem możesz przejrzeć menu i zrobić zakupy.</div>`;
    else if (dHoy > 30) banner = `<div class="banner"><b>Za Tobą całe 30 dni!</b> Możesz wrócić do dowolnego dnia albo zacząć od nowa w Ustawieniach.</div>`;
    const etiqueta = d === dHoy ? 'Dziś · ' + fecha(f) : fecha(f);
    const tipo = P.tipo === 'daniel' ? '<span class="badge">Dzień Daniela: strączki, warzywa i woda</span>' : P.tipo === 'mesa' ? '<span class="badge oro">Dzień długiego stołu: zaproś bliskich</span>' : '';
    const H = D.hierbas[P.h];
    const fila = (k, lbl, ns) => `<div class="card"><div class="comida">
        <button class="chk ${c[k] ? 'on' : ''}" data-act="comida" data-k="${k}" aria-label="Oznacz jako zrobione: ${lbl}">${CHECK}</button>
        <div class="info"><div class="lbl">${lbl}</div>${ns.map((n) => recLink(n)).join('')}</div></div></div>`;
    const hechas = ['des', 'alm', 'cen'].filter((k) => c[k]).length;
    return `${banner}
      <div class="dia-cab"><button class="nav" data-act="dia" data-d="-1" ${d <= 1 ? 'disabled' : ''} aria-label="Poprzedni dzień">‹</button>
        <div class="dia-num"><b>Dzień ${d} z 30</b><small>${esc(etiqueta)}</small></div>
        <button class="nav" data-act="dia" data-d="1" ${d >= 30 ? 'disabled' : ''} aria-label="Następny dzień">›</button></div>
      <div class="prog"><i style="width:${(d / 30) * 100}%"></i></div>
      ${tipo}
      <blockquote class="vs" style="margin-top:10px">${cyt(P.ref, P.v)}<cite>${esc(P.ref)}</cite></blockquote>
      ${vozBtn(P.v + ' ' + leerRef(P.ref), 'Przeczytaj werset na głos')}
      <h2 class="t">Twój stół na dziś</h2>
      ${fila('des', 'Śniadanie', P.des)}${fila('alm', 'Obiad', P.alm)}${fila('cen', 'Kolacja', P.cen)}
      <div class="card hierba"><div class="comida">
        <button class="chk ${c.h ? 'on' : ''}" data-act="comida" data-k="h" aria-label="Oznacz jako zrobione: gorzkie zioło dnia">${CHECK}</button>
        <div class="info"><div class="lbl">Gorzkie zioło dnia</div>
          <h3 style="margin:4px 0">${esc(H.n)}</h3><p style="margin:0 0 6px">${esc(H.como)}</p>
          <p style="margin:0;font-style:italic;color:var(--marron2)">„…spożyją je z chlebem niekwaszonym i gorzkimi ziołami” (Wj 12,8)</p>
          ${recLink(H.rec, 'Przepis na dziś')}</div></div></div>
      ${hechas === 3 ? '<div class="hecho">Dzień ukończony! Bogu dzięki za ten stół.</div>' : `<p class="sub" style="text-align:center">Zaznaczaj każdy posiłek po przygotowaniu (${hechas} z 3).</p>`}
      <div style="margin-top:14px"><a class="btn oro full" href="#/seguimiento">Wieczorem: zapisz, jak się czułaś</a></div>
      ${avisoMed}`;
  };

  const METRICAS = [
    { k: 'h', q: 'Wzdęcia przy kolacji', a: 'Wcale', b: 'Bardzo duże', menos: true },
    { k: 'n', q: 'Pobudki o 3 w nocy lub nocne swędzenie', a: 'Wcale', b: 'Bardzo często', menos: true },
    { k: 's', q: 'Jak spałaś', a: 'Bardzo źle', b: 'Bardzo dobrze', menos: false },
    { k: 'e', q: 'Energia po południu', a: 'Bardzo mało', b: 'Dużo', menos: false },
  ];
  const COL_BIEN = ['#2f6b2a', '#6a8f2b', '#b08a1e', '#c66a1e', '#a8361f'];
  const colorDe = (m, v) => (m.menos ? COL_BIEN[v - 1] : COL_BIEN[5 - v]);

  function racha() {
    const reg = registros(); let f = hoy(); let n = 0;
    if (!reg[f]) f = addDays(f, -1);
    while (reg[f] && Object.keys(reg[f]).length) { n++; f = addDays(f, -1); }
    return n;
  }

  function grafico(m) {
    const reg = registros();
    const W = 320, H = 150, L = 26, Rr = 8, T = 10, B = 24;
    const x = (d) => L + ((d - 1) / 29) * (W - L - Rr);
    const y = (v) => T + ((5 - v) / 4) * (H - T - B);
    const pts = [];
    for (let d = 1; d <= 30; d++) { const r = reg[fechaDe(d)]; if (r && r[m.k]) pts.push([d, r[m.k]]); }
    const color = m.menos ? '#9a2f22' : '#2f6b2a';
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Wykres: ${esc(m.q)}"><defs><linearGradient id="g${m.k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d4b06a" stop-opacity=".55"/><stop offset="1" stop-color="#d4b06a" stop-opacity="0"/></linearGradient></defs>`;
    for (let v = 1; v <= 5; v++) s += `<line x1="${L}" x2="${W - Rr}" y1="${y(v)}" y2="${y(v)}" stroke="#ead9b6" stroke-width="1"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#7d6a55" font-family="sans-serif">${v}</text>`;
    [1, 7, 14, 21, 30].forEach((d) => { s += `<text x="${x(d)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="#7d6a55" font-family="sans-serif">${d === 1 ? 'Dzień 1' : d}</text>`; });
    const dh = diaDe(hoy()); if (dh >= 1 && dh <= 30) s += `<line x1="${x(dh)}" x2="${x(dh)}" y1="${T}" y2="${H - B}" stroke="#b0863a" stroke-dasharray="3 3"/>`;
    if (pts.length) {
      const line = pts.map((p, i) => (i ? 'L' : 'M') + x(p[0]).toFixed(1) + ' ' + y(p[1]).toFixed(1)).join(' ');
      if (pts.length > 1) s += `<path d="${line} L${x(pts[pts.length - 1][0]).toFixed(1)} ${H - B} L${x(pts[0][0]).toFixed(1)} ${H - B} Z" fill="url(#g${m.k})"/>`;
      s += `<path d="${line}" fill="none" stroke="#7a5230" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`;
      pts.forEach((p, i) => { s += `<circle cx="${x(p[0])}" cy="${y(p[1])}" r="${i === pts.length - 1 ? 6 : 4}" fill="${colorDe(m, p[1])}" stroke="#fff" stroke-width="2"/>`; });
    } else s += `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" font-size="13" fill="#7d6a55" font-family="sans-serif">Tu pojawią się Twoje oceny</text>`;
    s += '</svg>';
    let tend = '<p class="tend neutro">Zapisz jeszcze kilka wieczorów, aby zobaczyć swój trend.</p>';
    if (pts.length >= 2) {
      const k = Math.max(1, Math.min(3, Math.floor(pts.length / 2)));
      const a = pts.slice(0, k).reduce((t, p) => t + p[1], 0) / k, b = pts.slice(-k).reduce((t, p) => t + p[1], 0) / k;
      const mejora = m.menos ? b < a - 0.2 : b > a + 0.2;
      if (mejora) tend = `<p class="tend bien">${m.menos ? 'Wartość spada' : 'Wartość rośnie'}: średnio z ${num(a)} do ${num(b)}. Tak trzymaj!</p>`;
      else tend = `<p class="tend neutro">Średnia z pierwszych wieczorów: ${num(a)} · z ostatnich: ${num(b)}. Regularne zapiski pomagają zauważyć zmiany.</p>`;
    }
    return `<div class="card graf"><h3 style="font-size:18px">${esc(m.q)}</h3>${s}${tend}</div>`;
  }

  V.seguimiento = function () {
    if (!inicio()) return V.hoy();
    if (!fechaSeg) fechaSeg = hoy();
    const reg = registros(), r = reg[fechaSeg] || {};
    const d = diaDe(fechaSeg);
    const nombre = fechaSeg === hoy() ? 'Dziś wieczorem' : fecha(fechaSeg);
    const metr = METRICAS.map((m) => `<div class="metric"><div class="q">${esc(m.q)}</div>
      <div class="escala" role="group" aria-label="${esc(m.q)}">${[1, 2, 3, 4, 5].map((v) => `<button data-act="marca" data-k="${m.k}" data-v="${v}" class="${r[m.k] === v ? 'on' : ''}" style="${r[m.k] === v ? 'background:' + colorDe(m, v) : ''}">${v}</button>`).join('')}</div>
      <div class="h"><span>1 = ${esc(m.a)}</span><span>5 = ${esc(m.b)}</span></div></div>`).join('');
    const dh = diaDe(hoy());
    let cal = '';
    let cumplidos = 0;
    for (let i = 1; i <= 30; i++) {
      const ok = cumplido(i); if (ok) cumplidos++;
      const cls = [ok ? 'ok' : '', reg[fechaDe(i)] ? 'reg' : '', i === dh ? 'hoy' : '', i > dh ? 'fut' : ''].join(' ');
      cal += `<div class="${cls}">${ok ? '✓' : i}</div>`;
    }
    const noches = Object.keys(reg).filter((k) => Object.keys(reg[k]).length).length;
    const rach = racha();
    return `<h1 class="t">Mój dziennik</h1><p class="sub">Każdego wieczoru 30 sekund: zaznacz od 1 do 5, jak się dziś czułaś.</p>
      <div class="stats"><div class="stat fuego"><b>${rach}</b><span>${odm(rach, 'wieczór', 'wieczory', 'wieczorów')} z rzędu</span></div>
        <div class="stat"><b>${cumplidos}<small style="font-size:17px">/30</small></b><span>${odm(cumplidos, 'ukończony dzień', 'ukończone dni', 'ukończonych dni')}</span></div>
        <div class="stat"><b>${noches}</b><span>${odm(noches, 'zapisany wieczór', 'zapisane wieczory', 'zapisanych wieczorów')}</span></div></div>
      <div class="card">
        <div class="dia-cab"><button class="nav" data-act="noche" data-d="-1" aria-label="Poprzedni wieczór">‹</button>
          <div class="dia-num"><b style="font-size:24px">${esc(nombre)}</b><small>${d >= 1 && d <= 30 ? 'Dzień ' + d + ' planu' : 'Poza planem na 30 dni'}</small></div>
          <button class="nav" data-act="noche" data-d="1" ${fechaSeg >= hoy() ? 'disabled' : ''} aria-label="Następny wieczór">›</button></div>
        ${metr}
        <p class="sub" style="margin:12px 0 0;font-size:15px">Zapisuje się automatycznie, w Twoim telefonie.</p></div>
      <h2 class="t">Twoje 30 dni</h2>
      <div class="cal">${cal}</div>
      <div class="leyenda"><span>✓ na złoto: dzień ukończony (3 posiłki)</span><span>• kropka: zapisany wieczór</span></div>
      <h2 class="t">Twoje wykresy</h2>
      ${METRICAS.map(grafico).join('')}
      <p class="aviso-med">Ten dziennik jest tylko dla Ciebie i ma Cię zachęcać; nie jest diagnozą. Nie zastępuje lekarza ani przepisanych leków; w razie jakichkolwiek objawów skonsultuj się ze specjalistą.</p>`;
  };

  const favs = () => S.get('favoritas', []);
  function listaRecetas() {
    const q = norm(filtroRec.q); const fv = favs();
    let rs = D.recs;
    if (filtroRec.cap === 'fav') rs = rs.filter((r) => fv.includes(r.n));
    else if (filtroRec.cap !== 'todas') rs = rs.filter((r) => r.cap === +filtroRec.cap);
    if (q) { const ws = q.split(' ').map(rdzen); rs = rs.filter((r) => ws.every((w) => r._q.includes(w)) || String(r.n) === q); }
    if (!rs.length) return `<p class="sub" style="margin-top:20px">${filtroRec.cap === 'fav' && !q ? 'Nie masz jeszcze ulubionych. Otwórz przepis i dotknij „Do ulubionych”.' : 'Brak przepisów dla tego hasła. Spróbuj innego słowa.'}</p>`;
    return `<p class="barra-super">${rs.length} ${odm(rs.length, 'przepis', 'przepisy', 'przepisów')}</p>` +
      rs.map((r) => `<a class="rec" href="#/receta/${r.n}"><span class="rn">${r.n}</span><span>${esc(r.t)}<small>${esc(r.tiempo)} · ${esc(r.porc)}</small></span>${fv.includes(r.n) ? '<span class="estrella">★</span>' : ''}</a>`).join('');
  }
  V.recetas = function () {
    const chips = [['todas', 'Wszystkie'], ['fav', '★ Ulubione']].concat(D.caps.map((c, i) => [String(i), c.t.split(':')[0]]));
    return `<h1 class="t">Przepisy</h1><p class="sub">Wszystkie 100 przepisów z książki, każdy ze swoim wersetem.</p>
      <div class="buscar"><input type="search" id="q-rec" placeholder="Szukaj: soczewica, kurczak…" value="${esc(filtroRec.q)}" autocomplete="off" aria-label="Szukaj przepisów"></div>
      <div class="chips">${chips.map(([k, t]) => `<button data-act="cap" data-c="${k}" class="${filtroRec.cap === k ? 'on' : ''}">${esc(t)}</button>`).join('')}</div>
      <div class="lista-rec" id="lista-rec">${listaRecetas()}</div>`;
  };

  function textoReceta(r) {
    return `${r.t}. ${r.v} ${leerRef(r.ref)}. Ilość: ${r.porc}. Czas: ${r.tiempo}. Składniki: ${r.ing.join('. ')}. Przygotowanie: ` +
      r.pasos.map((p, i) => `Krok ${i + 1}. ${p}`).join(' ') + (r.nota ? ' Na Twój stół: ' + r.nota : '');
  }
  V.receta = function (n) {
    const r = R[n]; if (!r) return '<p>Nie znaleziono tego przepisu.</p>';
    const fav = favs().includes(r.n);
    const usos = [];
    D.plan.forEach((p) => [['des', 'śniadanie'], ['alm', 'obiad'], ['cen', 'kolacja']].forEach(([k, t]) => { if (p[k].includes(r.n)) usos.push(`Dzień ${p.d} (${t})`); }));
    return `<a class="volver" href="#/recetas" data-act="volver">‹ Wróć</a>
      <div class="r-cap">${esc(D.caps[r.cap].t)} · Przepis nr ${r.n}</div>
      <h1 class="t">${esc(r.t)}</h1>
      <blockquote class="vs">${cyt(r.ref, r.v)}<cite>${esc(r.ref)}</cite></blockquote>
      <div class="r-meta"><span><b>Ilość:</b> ${esc(r.porc)}</span><span><b>Czas:</b> ${esc(r.tiempo)}</span></div>
      <div class="r-acc">
        <button class="btn sec fav ${fav ? 'on' : ''}" data-act="fav" data-n="${r.n}">${fav ? '★ Ulubiony' : '☆ Do ulubionych'}</button>
        <button class="btn" data-act="cocina" data-n="${r.n}">Tryb gotowania</button></div>
      ${vozBtn(textoReceta(r), 'Przeczytaj przepis na głos')}
      <h2 class="t">Składniki</h2>
      <ul class="ing">${r.ing.map((x) => `<li data-act="ing">${esc(x)}</li>`).join('')}</ul>
      <h2 class="t">Przygotowanie</h2>
      <ol class="pasos">${r.pasos.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
      ${r.nota ? `<div class="nota"><b>Na Twój stół:</b> ${esc(r.nota)}</div>` : ''}
      ${usos.length ? `<p class="en-plan" style="margin-top:16px"><b>W Twoim planie:</b> ${usos.join(' · ')}</p>` : ''}`;
  };

  let wake = null, coc = null;
  async function pedirWake() {
    try { if ('wakeLock' in navigator) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); return true; } } catch (e) { /* sin permiso */ }
    return false;
  }
  async function abrirCocina(n) {
    coc = { n, i: 0, wl: await pedirWake() };
    pintarCocina();
  }
  function pintarCocina() {
    const el = $('#cocina');
    if (!coc) { el.hidden = true; el.innerHTML = ''; return; }
    const r = R[coc.n], tot = r.pasos.length, i = coc.i;
    el.hidden = false;
    el.innerHTML = `<div class="co-top"><b>${esc(r.t)}</b><button class="co-x" data-act="cerrar-cocina" aria-label="Wyjdź z trybu gotowania">✕</button></div>
      <div class="co-wl ${coc.wl ? '' : 'no'}">${coc.wl ? '✓ Ekran pozostanie włączony' : 'Twój telefon nie pozwala utrzymać włączonego ekranu: dotknij go co jakiś czas.'}</div>
      <div class="co-paso">${i < 0 ? `<div class="co-n">Składniki</div><ul class="ing co-ing">${r.ing.map((x) => `<li data-act="ing">${esc(x)}</li>`).join('')}</ul>`
        : `<div class="co-n">Krok ${i + 1} z ${tot}</div><div class="co-txt">${esc(r.pasos[i])}</div>`}
        ${i >= 0 ? vozBtn('Krok ' + (i + 1) + '. ' + r.pasos[i], 'Przeczytaj ten krok') : ''}</div>
      <div class="co-nav"><button class="btn sec" data-act="paso" data-d="-1" ${i < 0 ? 'disabled' : ''}>${i === 0 ? 'Składniki' : '‹ Wstecz'}</button>
        <button class="btn" data-act="paso" data-d="1" ${i >= tot - 1 ? 'data-fin="1"' : ''}>${i >= tot - 1 ? 'Gotowe!' : 'Dalej ›'}</button></div>`;
  }
  document.addEventListener('visibilitychange', () => { if (coc && document.visibilityState === 'visible' && !wake) pedirWake(); });

  V.super = function () {
    if (semanaVista == null) { const d = inicio() ? diaDe(hoy()) : 1; semanaVista = Math.min(4, Math.max(1, Math.ceil(Math.max(1, d) / 7))); }
    const w = D.compras[semanaVista - 1], marc = S.get('super', {})['w' + semanaVista] || {};
    let tot = 0, hechos = 0;
    const grupos = w.grupos.map((g, gi) => `<div class="grupo"><h3>${esc(g.t)}</h3>${g.items.map((it, ii) => {
      const k = gi + '-' + ii, on = !!marc[k]; tot++; if (on) hechos++;
      return `<button class="item ${on ? 'on' : ''}" data-act="item" data-k="${k}"><span class="chk ${on ? 'on' : ''}">${CHECK}</span><span class="tx">${esc(it)}</span></button>`;
    }).join('')}</div>`).join('');
    const dias = semanaVista === 4 ? 'dni 22–30' : `dni ${(semanaVista - 1) * 7 + 1}–${semanaVista * 7}`;
    return `<h1 class="t">Lista zakupów</h1><p class="sub">Ilości orientacyjne dla 2–4 osób. Dotknij tego, co już masz w koszyku.</p>
      <div class="semanas">${[1, 2, 3, 4].map((s) => `<button data-act="semana" data-s="${s}" class="${s === semanaVista ? 'on' : ''}">Tydzień ${s}</button>`).join('')}</div>
      <p class="barra-super">Tydzień ${semanaVista} · ${dias} · gotowe: <span id="cuenta">${hechos} z ${tot}</span></p>
      <div class="prog"><i id="prog-super" style="width:${tot ? (hechos / tot) * 100 : 0}%"></i></div>
      ${grupos}
      <div class="card" style="margin-top:20px"><h3>Dodatki na ten tydzień</h3><p style="margin:0">${linkRecetas(w.extras)}</p></div>
      <button class="btn sec full" data-act="limpiar-super" style="margin-top:8px">Odznacz cały tydzień ${semanaVista}</button>`;
  };

  const POPULARES = ['Kiełbasa', 'Krewetki', 'Boczek', 'Szynka', 'Kaszanka', 'Parówki', 'Smalec', 'Wołowina', 'Kurczak', 'Karp', 'Śledź', 'Węgorz'];
  const ETQ = { L: 'Czyste', I: 'Nieczyste', R: 'Sprawdź' };
  let qLimpio = '';
  function buscarAlimentos(q) {
    q = norm(q); if (!q) return [];
    const res = [];
    D.alimentos.forEach((a, i) => {
      let p = 0;
      a._k.forEach((k) => { if (k === q) p = Math.max(p, 100); else if (k.startsWith(q)) p = Math.max(p, 60); else if (k.includes(q)) p = Math.max(p, 30); else if (rdzen(q).length > 3 && k.startsWith(rdzen(q))) p = Math.max(p, 25); else if (q.includes(k) && k.length > 3) p = Math.max(p, 20); });
      if (p) res.push([p, i]);
    });
    return res.sort((a, b) => b[0] - a[0] || D.alimentos[a[1]].n.localeCompare(D.alimentos[b[1]].n, 'pl')).slice(0, 10).map((x) => x[1]);
  }
  function resultadosLimpio() {
    if (!qLimpio) return `<h2 class="t" style="font-size:19px">Najczęściej wyszukiwane</h2><div class="populares chips" style="flex-wrap:wrap">${POPULARES.map((p) => `<button data-act="ver-alim" data-n="${esc(p)}">${esc(p)}</button>`).join('')}</div>`;
    const r = buscarAlimentos(qLimpio);
    if (!r.length) return `<div class="card"><h3>Nie ma tego na liście</h3><p>Skorzystaj z zasad z Kpł 11:</p>
      <ul><li><b>Zwierzęta lądowe:</b> czyste, jeśli mają rozdzielone kopyto <i>i</i> przeżuwają (krowa, owca, koza, jeleń).</li>
      <li><b>Zwierzęta wodne:</b> czyste, jeśli mają płetwy <i>i</i> łuski.</li><li><b>Ptaki:</b> drób hodowlany jest czysty; ptaki drapieżne i padlinożerne nie.</li>
      <li><b>To, co rodzi ziemia</b> (ziarna, strączki, warzywa i owoce), jest czyste (Rdz 1,29).</li><li>W przypadku produktów przetworzonych <b>czytaj etykietę</b>: mogą zawierać wieprzowinę.</li></ul></div>`;
    return '<div class="res-lista">' + r.map((i) => { const a = D.alimentos[i]; return `<button data-act="ver-alim" data-i="${i}"><span class="punto ${a.s}"></span><span>${esc(a.n)}</span><small style="color:${a.s === 'L' ? 'var(--verde)' : a.s === 'I' ? 'var(--rojo)' : 'var(--ambar)'}">${ETQ[a.s]}</small></button>`; }).join('') + '</div>';
  }
  V.limpio = function () {
    return `<h1 class="t">Czy to czyste?</h1><p class="sub">Kpł 11 uczy odróżniać to, co czyste, od tego, co nieczyste. Wpisz produkt i sprawdź, co mówi o nim Biblia.</p>
      <div class="buscar"><input type="search" id="q-limpio" placeholder="Np. kiełbasa, krewetki, karp…" value="${esc(qLimpio)}" autocomplete="off" aria-label="Szukaj produktu"></div>
      <div id="res-limpio">${resultadosLimpio()}</div>
      <div style="margin-top:20px"><a class="btn sec full" href="#/guia">Przewodnik: co czyste, a co nieczyste</a></div>
      <p class="aviso-med">Przewodnik biblijny i kulinarny. Nie jest to porada medyczna.</p>`;
  };
  V.alimento = function (i) {
    const a = D.alimentos[i]; if (!a) return V.limpio();
    const sello = { L: '✓ CZYSTE', I: '✗ NIECZYSTE', R: '⚠ SPRAWDŹ ETYKIETĘ' }[a.s];
    const verso = D.versos[a.r];
    return `<a class="volver" href="#/limpio">‹ Szukaj innego produktu</a>
      <div class="veredicto ${a.s}"><div class="sello">${sello}</div><h2>${esc(a.n)}</h2>
        ${a.a.length ? `<p class="sub" style="margin:-6px 0 10px;font-size:16px">Także: ${esc(a.a.join(', '))}</p>` : ''}
        ${a.nota ? `<p style="margin:0 0 12px">${esc(a.nota)}</p>` : ''}
        <blockquote class="vs">${cyt(a.r, verso)}<cite>${esc(a.r)}</cite></blockquote>
        ${vozBtn(a.n + '. ' + ETQ[a.s] + '. ' + (a.nota ? a.nota + ' ' : '') + verso + ' ' + leerRef(a.r), 'Przeczytaj na głos')}
        ${a.alt ? `<div class="alt"><b>${a.s === 'L' ? 'Jak to podać:' : 'Co zjeść zamiast tego:'}</b> ${linkRecetas(a.alt)}</div>` : ''}</div>
      <div class="buscar"><input type="search" id="q-limpio" placeholder="Szukaj innego produktu…" autocomplete="off" aria-label="Szukaj produktu"></div>
      <div id="res-limpio"></div>`;
  };
  V.guia = function () {
    return `<a class="volver" href="#/limpio">‹ Wróć do „Czy to czyste?”</a><div class="guia">${D.guia}</div>${avisoMed}`;
  };

  let soVista = null;
  const PASOS = {
    ios: [['Otwórz link w Safari', 'Safari to przeglądarka z ikoną niebieskiego kompasu. Na dole dotknij przycisku <b>Udostępnij</b> (kwadrat ze strzałką w górę). <i>Jeśli go nie widzisz, dotknij trzech kropek •••, a potem Udostępnij.</i>'],
      ['Do ekranu głównego', 'W menu, które się wysunie, przewiń listę i dotknij <b>„Do ekranu głównego”</b>.'],
      ['Dotknij „Dodaj”', 'Zobaczysz ikonę i nazwę <b>Mój Stół</b>. Dotknij <b>Dodaj</b> w prawym górnym rogu.'],
      ['Gotowe!', 'Ikona „Mój Stół” pojawi się na ekranie głównym. Otwieraj aplikację zawsze tą ikoną: działa bez internetu.']],
    and: [['Otwórz link w Chrome', 'Chrome to przeglądarka z ikoną kolorowego koła. Dotknij <b>trzech kropek ⋮</b> w prawym górnym rogu.'],
      ['Zainstaluj aplikację', 'Dotknij <b>„Zainstaluj aplikację”</b>. Na niektórych telefonach opcja nazywa się <b>„Dodaj do ekranu głównego”</b>.'],
      ['Potwierdź', 'W okienku dotknij <b>Zainstaluj</b> (lub <b>Dodaj</b>).'],
      ['Gotowe!', 'Ikona „Mój Stół” będzie na ekranie głównym i na liście aplikacji. Otwieraj aplikację zawsze tą ikoną: działa bez internetu.']],
  };
  V.instalar = function () {
    if (!soVista) soVista = esIOS ? 'ios' : 'and';
    let arriba = '';
    if (instalada()) arriba = '<div class="ok-inst">✓ Aplikacja „Mój Stół” jest już zainstalowana. Niech Pan błogosławi Twoją kuchnię!</div>';
    else if (INAPP) arriba = `<div class="banner"><b>Najpierw otwórz ten link w ${NAV}.</b> Jesteś teraz wewnątrz ${esc(INAPP)}, a stąd nie da się zainstalować „Mojego Stołu”.
        <img src="img/inapp.svg" alt="Dotknij trzech kropek i wybierz Otwórz w przeglądarce" style="width:150px;display:block;margin:12px auto">
        <div class="fila"><button class="btn oro" data-act="copiar">Skopiuj link</button>${esAndroid ? '<button class="btn sec" data-act="chrome">Otwórz w Chrome</button>' : ''}</div></div>`;
    else if (deferredPrompt) arriba = '<button class="btn oro full" data-act="instalar" style="min-height:64px;font-size:21px">Zainstaluj „Mój Stół”</button><p class="sub" style="text-align:center">Jedno dotknięcie i masz ją na ekranie głównym.</p>';
    const pasos = PASOS[soVista].map(([t, d], i) => `<div class="paso"><img src="img/${soVista}-${i + 1}.svg" alt="" loading="lazy"><div><h3><span>${i + 1}</span>${t}</h3><p>${d}</p></div></div>`).join('');
    return `<h1 class="t">Zainstaluj „Mój Stół” w telefonie</h1><p class="sub">Zajmuje to minutę i robi się to tylko raz. Potem otwierasz ją jak każdą inną aplikację, nawet bez internetu.</p>
      ${arriba}
      <div class="so-tabs"><button data-act="so" data-s="ios" class="${soVista === 'ios' ? 'on' : ''}">iPhone</button><button data-act="so" data-s="and" class="${soVista === 'and' ? 'on' : ''}">Android</button></div>
      ${pasos}
      <div class="card"><h3>Link otworzył się w aplikacji Gmail, Facebook, Instagram lub WhatsApp?</h3>
        <p>Dotknij trzech kropek (••• lub ⋮) i wybierz <b>„Otwórz w przeglądarce”</b>, <b>„Otwórz w Safari”</b> albo <b>„Otwórz w Chrome”</b>. Jeśli nie widzisz tej opcji, skopiuj link i wklej go w ${NAV}.</p>
        <button class="btn sec" data-act="copiar">Skopiuj link</button></div>`;
  };

  V.ajustes = function () {
    return `<h1 class="t">Ustawienia</h1>
      <div class="card"><h3>Data rozpoczęcia planu</h3>
        <label class="campo" for="f-ini2">Twój Dzień 1</label><input type="date" id="f-ini2" value="${inicio() || hoy()}">
        <div style="margin-top:12px"><button class="btn" data-act="guardar-inicio">Zapisz datę</button></div></div>
      ${vozAjustes()}
      <div class="card"><h3>Instalacja w telefonie</h3><a class="btn sec" href="#/instalar">Zobacz instrukcję instalacji</a></div>
      <div class="card"><h3>Twoje dane</h3><p>Zaznaczenia, ulubione przepisy i dziennik są zapisywane tylko w tym telefonie.</p>
        <button class="btn sec" data-act="borrar">Usuń wszystkie moje dane</button></div>
      <div class="card"><h3>O aplikacji</h3><p>Mój Biblijny Stół · Wydanie pełne. Uzupełnienie „Biblijnej Książki Kucharskiej”.</p>
        <p style="font-size:15px">Wersety przytoczono w oparciu o katolickie przekłady Pisma Świętego; część z nich sparafrazowano (oznaczenie „por.”).</p></div>
      ${avisoMed}`;
  };

  function ruta() {
    const h = (location.hash || '#/hoy').slice(2).split('/');
    return { v: h[0] || 'hoy', p: h[1] };
  }
  function render() {
    parar();
    if (!D) return;
    const { v, p } = ruta();
    sayN = 0; for (const k in SAY) delete SAY[k];
    let html;
    if (v === 'receta') html = V.receta(+p);
    else if (v === 'alimento') html = V.alimento(+p);
    else html = (V[v] || V.hoy)();
    const main = $('#v'); main.innerHTML = html;
    const tab = { receta: 'recetas', alimento: 'limpio', guia: 'limpio' }[v] || v;
    $$('.tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === tab));
    if (!render.mismo) window.scrollTo(0, 0);
    render.mismo = false;
    botonInstalar();
  }
  const repintar = () => { const y = window.scrollY; render.mismo = true; render(); window.scrollTo(0, y); };

  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-act]'); if (!el) return;
    const a = el.dataset.act;
    if (a === 'volver') { ev.preventDefault(); if (history.length > 1) history.back(); else location.hash = '#/recetas'; return; }
    if (a === 'empezar' || a === 'guardar-inicio') {
      const v = $(a === 'empezar' ? '#f-ini' : '#f-ini2').value || hoy();
      S.set('inicio', v); diaVista = null; fechaSeg = null; semanaVista = null;
      toast('Początek planu: ' + fecha(v, { day: 'numeric', month: 'long' }));
      if (a === 'empezar') render(); else location.hash = '#/hoy';
    } else if (a === 'dia') { diaVista = Math.min(30, Math.max(1, diaVista + +el.dataset.d)); repintar(); }
    else if (a === 'comida') {
      const c = comidas(), k = 'd' + diaVista; c[k] = c[k] || {}; c[k][el.dataset.k] = !c[k][el.dataset.k]; S.set('comidas', c);
      if (cumplido(diaVista) && el.dataset.k !== 'h' && c[k][el.dataset.k]) toast('Dzień ukończony! ✓'); repintar();
    } else if (a === 'noche') { const n = addDays(fechaSeg, +el.dataset.d); if (n <= hoy()) { fechaSeg = n; repintar(); } }
    else if (a === 'marca') {
      const reg = registros(); reg[fechaSeg] = reg[fechaSeg] || {}; reg[fechaSeg][el.dataset.k] = +el.dataset.v; S.set('seguimiento', reg);
      const r = reg[fechaSeg]; toast(Object.keys(r).length === 4 ? 'Wieczór zapisany! ✓' : 'Zapisano ✓'); repintar();
    } else if (a === 'cap') { filtroRec.cap = el.dataset.c; $$('.chips button').forEach((b) => b.classList.toggle('on', b === el)); $('#lista-rec').innerHTML = listaRecetas(); }
    else if (a === 'fav') {
      const n = +el.dataset.n; let f = favs(); f = f.includes(n) ? f.filter((x) => x !== n) : f.concat(n); S.set('favoritas', f);
      const on = f.includes(n); el.classList.toggle('on', on); el.textContent = on ? '★ Ulubiony' : '☆ Do ulubionych'; toast(on ? 'Dodano do ulubionych' : 'Usunięto z ulubionych');
    } else if (a === 'ing') el.classList.toggle('on');
    else if (a === 'cocina') abrirCocina(+el.dataset.n);
    else if (a === 'paso') {
      if (el.dataset.fin) { cerrarCocina(); toast('Smacznego!'); return; }
      parar(); coc.i = Math.max(-1, Math.min(R[coc.n].pasos.length - 1, coc.i + +el.dataset.d)); pintarCocina();
    } else if (a === 'cerrar-cocina') cerrarCocina();
    else if (a === 'semana') { semanaVista = +el.dataset.s; repintar(); }
    else if (a === 'item') {
      const m = S.get('super', {}), w = 'w' + semanaVista; m[w] = m[w] || {}; m[w][el.dataset.k] = !m[w][el.dataset.k]; S.set('super', m);
      const on = m[w][el.dataset.k]; el.classList.toggle('on', on); el.querySelector('.chk').classList.toggle('on', on);
      const tot = $$('.item').length, h = $$('.item.on').length; $('#cuenta').textContent = h + ' z ' + tot; $('#prog-super').style.width = (h / tot) * 100 + '%';
      if (h === tot) toast('Lista gotowa! ✓');
    } else if (a === 'limpiar-super') {
      if (confirm('Odznaczyć całą listę na tydzień ' + semanaVista + '?')) { const m = S.get('super', {}); delete m['w' + semanaVista]; S.set('super', m); repintar(); }
    } else if (a === 'ver-alim') {
      let i = el.dataset.i;
      if (i == null) { const r = buscarAlimentos(el.dataset.n); i = r[0]; }
      if (i != null) location.hash = '#/alimento/' + i;
    } else if (a === 'so') { soVista = el.dataset.s; repintar(); }
    else if (a === 'copiar') copiarEnlace();
    else if (a === 'chrome') abrirEnChrome();
    else if (a === 'instalar') {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then((c) => { if (c.outcome === 'accepted') toast('Trwa instalacja!'); deferredPrompt = null; repintar(); });
    } else if (a === 'borrar') {
      if (confirm('Usuniesz datę rozpoczęcia, zaznaczenia, ulubione przepisy i dziennik. Na pewno?')) {
        Object.keys(localStorage).filter((k) => k.startsWith('mbstol.')).forEach((k) => localStorage.removeItem(k));
        diaVista = fechaSeg = semanaVista = null; toast('Dane usunięte'); location.hash = '#/hoy'; render();
      }
    }
    
    else if (a === 'leer') Voz.hablar(SAY[el.dataset.say] || '', el);
    
  });
  function cerrarCocina() { parar(); coc = null; if (wake) { wake.release().catch(() => {}); wake = null; } pintarCocina(); }

  document.addEventListener('input', (ev) => {
    const t = ev.target;
    if (t.id === 'q-rec') { filtroRec.q = t.value; $('#lista-rec').innerHTML = listaRecetas(); }
    else if (t.id === 'q-limpio') {
      qLimpio = t.value;
      if (ruta().v !== 'limpio') { history.replaceState(null, '', '#/limpio'); render(); const i = $('#q-limpio'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); return; }
      $('#res-limpio').innerHTML = resultadosLimpio();
    }
    
    else if (t.id === 'vel') { S.set('vel', +t.value); $('#vel-v').textContent = num(+t.value); }
    
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && ev.target.id === 'q-limpio') { const r = buscarAlimentos(ev.target.value); if (r.length) { ev.target.blur(); location.hash = '#/alimento/' + r[0]; } }
    if (ev.key === 'Escape' && coc) cerrarCocina();
  });

  window.addEventListener('hashchange', render);
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; botonInstalar(); if (ruta().v === 'instalar') repintar(); });
  window.addEventListener('appinstalled', () => { deferredPrompt = null; toast('Aplikacja zainstalowana!'); botonInstalar(); });

  avisoInterno();
  fetch('data.json').then((r) => r.json()).then((d) => {
    D = d;
    D.recs.forEach((r) => { r._q = norm(r.t + ' ' + r.ing.join(' ') + ' ' + D.caps[r.cap].t); R[r.n] = r; });
    D.alimentos.forEach((a) => { a._k = [a.n].concat(a.a).map(norm); });
    render();
  }).catch(() => { $('#v').innerHTML = '<p class="cargando">Nie udało się wczytać aplikacji. Sprawdź połączenie i otwórz ją ponownie.</p>'; });

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {}); });
  }
})();
