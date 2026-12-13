/* 브랜드리움 어드민 화면. 데이터는 api.js(API) 에서만 읽고 쓴다. 사용자 입력은 화면에 넣기 전에 꼭 esc() 를 거친다. */
(() => {
'use strict';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const fmt = n => Math.round(+n || 0).toLocaleString('ko-KR');
const won = n => fmt(n) + '원';
// 큰 금액은 타일에서 줄여 쓴다: 6,377,453 → 637.7만원
const wonS = n => { n = Math.round(+n || 0); return n >= 1e8 ? (n / 1e8).toFixed(n >= 1e9 ? 0 : 1) + '억원' : n >= 1e5 ? (n / 1e4).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + '만원' : won(n); };
console.assert(wonS(6377453) === '637.7만원' && wonS(45000) === '45,000원' && wonS(123456789) === '1.2억원' && wonS(30000000) === '3000만원', 'wonS');
const pct = (a, b) => (b ? (a / b * 100).toFixed(1) + '%' : '-');
const D = 864e5;
const kday = API.kday;
const LS = API.LS;

const ST = { new: '새 문의', sent: '본사 전달', contacted: '상담 중', meeting: '미팅', contract: '계약', open: '오픈', hold: '보류', invalid: '무효' };
const ST_AG = { new: '새 문의', sent: '확인함', contacted: '상담', meeting: '제안서', contract: '계약', open: '운영 시작', hold: '보류', invalid: '무효' };
const FLOW = ['new', 'sent', 'contacted', 'meeting', 'contract', 'open', 'hold', 'invalid'];
const SRC = { ad: '네이버 광고', blog: '블로그', search: '검색', sns: 'SNS', direct: '직접 방문', etc: '기타' };
const WHERE = { blog: '블로그', place: '플레이스', web: '웹문서', ad: '광고' };
const SITE_ST = { pilot: '파일럿', active: '운영', paused: '중지' };
const CHECKS = [['disclosure', '정보공개서 등록 확인 (franchise.ftc.go.kr)'], ['direct1y', '직영점 1년 이상 운영 확인'], ['consign', '개인정보 처리위탁 계약 체결'], ['privacy', '본사 처리방침에 우리 회사를 수탁자로 기재'], ['copyOk', '광고·페이지 문구 본사 서면 승인']];
const WEEK = '일월화수목금토';

const maskName = n => { n = String(n || ''); if (n === '(파기)' || n.includes('*')) return n; return n.length <= 1 ? n : n.length === 2 ? n[0] + '*' : n[0] + '*'.repeat(n.length - 2) + n.slice(-1); };
const telFmt = p => String(p || '').replace(/\D/g, '').replace(/^(02|0\d{2})(\d{3,4})(\d{4})$/, '$1-$2-$3');
const maskTel = p => telFmt(p).replace(/^(\d+)-\d+-(\d{4})$/, '$1-****-$2') || '-';
const md = d => `${+d.slice(5, 7)}.${+d.slice(8, 10)}`;
const longDay = d => { const [y, m, dd] = d.split('-').map(Number); return `${m}월 ${dd}일 (${WEEK[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()]})`; };
const when = ts => { const s = (Date.now() - ts) / 1000; if (s < 60) return '방금'; if (s < 3600) return Math.floor(s / 60) + '분 전'; if (s < 86400) return Math.floor(s / 3600) + '시간 전'; if (s < 86400 * 7) return Math.floor(s / 86400) + '일 전'; return md(kday(ts)); };
const fullTime = ts => new Date(ts).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' });

/* ---------- 날짜 범위 ---------- */
const today = () => kday(Date.now());
const addDays = (d, n) => { const [y, m, dd] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10); };
const mk = (from, to, label) => { const days = []; for (let d = from; d <= to; d = addDays(d, 1)) days.push(d); return { from, to, days, label }; };
function range(p) {
  const t = today();
  if (p === 'month') return mk(t.slice(0, 8) + '01', t, '이번 달');
  if (p === 'prev') { const end = addDays(t.slice(0, 8) + '01', -1); return mk(end.slice(0, 8) + '01', end, '지난 달'); }
  if (/^\d{4}-\d{2}$/.test(p)) { const end = addDays(addDays(p + '-01', 32).slice(0, 8) + '01', -1); return mk(p + '-01', end < t ? end : t, `${+p.slice(5)}월`); }
  return mk(addDays(t, -(+p - 1)), t, `최근 ${p}일`);
}
const prevOf = r => mk(addDays(r.from, -r.days.length), addDays(r.from, -1), '');
console.assert(range('7').days.length === 7 && addDays('2026-12-31', 1) === '2027-01-01' && range('2026-02').days.length >= 28, 'range');

/* ---------- 상태 ---------- */
const S = { data: null, err: '', reveal: {}, sort: 'cost', adsPreview: null };
const sites = () => (S.data ? S.data.sites : []);
const siteName = id => (id === '_agency' ? '회사 사이트' : (sites().find(s => s.id === id) || {}).name || id);
const allIds = () => sites().map(s => s.id);

function stats(ids, r) {
  const inR = d => d >= r.from && d <= r.to;
  const daily = S.data.daily.filter(x => ids.includes(x.s) && inR(x.d));
  const leads = S.data.leads.filter(l => ids.includes(l.site) && inR(kday(l.ts)));
  const ads = S.data.ads.filter(a => ids.includes(a.site) && inR(a.d));
  const sum = (arr, k) => arr.reduce((a, x) => a + (+x[k] || 0), 0);
  const has = st => leads.filter(l => st.includes(l.status)).length;
  return {
    view: sum(daily, 'view'), uv: sum(daily, 'uv'), start: sum(daily, 'start'), call: sum(daily, 'call'), kakao: sum(daily, 'kakao'),
    mobile: daily.reduce((a, x) => a + (x.dev ? x.dev.m : 0), 0),
    leads: leads.length, cost: sum(ads, 'cost'), imp: sum(ads, 'imp'), clk: sum(ads, 'clk'),
    rankW: ads.reduce((a, x) => a + (+x.rank || 0) * (+x.imp || 0), 0),
    talk: has(['contacted', 'meeting', 'contract', 'open']), meet: has(['meeting', 'contract', 'open']), contract: has(['contract', 'open']), open: has(['open']),
    adLeads: leads.filter(l => l.src === 'ad').length, daily, list: leads, ads
  };
}
const perDay = (st, r, k) => r.days.map(d => st.daily.filter(x => x.d === d).reduce((a, x) => a + (+x[k] || 0), 0));
const leadsPerDay = (st, r) => r.days.map(d => st.list.filter(l => kday(l.ts) === d).length);
const isLate = l => ['new', 'sent'].includes(l.status) && !l.contactedAt && Date.now() - l.ts > D && l.name !== '(파기)';

/* ---------- 알림 목록 ---------- */
function alerts() {
  const out = [], now = Date.now(), L = S.data.leads, t = today();
  sites().filter(s => s.status !== 'paused').forEach(s => {
    const late = L.filter(l => l.site === s.id && isLate(l)).length;
    if (late) out.push(['bad', `${s.name}: 문의 ${late}건이 하루 넘게 본사 연락 기록이 없어요.`, `#leads?site=${s.id}&status=late`, '확인하기']);
    const dv = d => S.data.daily.filter(x => x.s === s.id && x.d === d).reduce((a, x) => a + x.view, 0);
    let before = 0;
    for (let i = 2; i < 16; i++) before += dv(addDays(t, -i));
    if (before > 0 && dv(t) + dv(addDays(t, -1)) === 0) out.push(['warn', `${s.name}: 이틀째 방문 기록이 없어요. 사이트가 열리는지, 추적 코드가 붙어 있는지 확인하세요.`, `#sites?id=${s.id}`, '업체 보기']);
    const chk = s.disclosureChecked ? Date.parse(s.disclosureChecked) : 0;
    if (!chk || now - chk > 90 * D) out.push(['warn', `${s.name}: 정보공개서 등록 확인이 ${chk ? '90일 넘었어요' : '없어요'}. 등록 전 본사는 모집 광고를 하지 않아요.`, `#sites?id=${s.id}`, '확인 기록하기']);
    const r14 = range('14'), kw = {};
    S.data.ads.filter(a => a.site === s.id && a.d >= r14.from).forEach(a => { kw[a.kw] = (kw[a.kw] || 0) + (+a.cost || 0); });
    Object.keys(kw).filter(k => kw[k] >= 50000 && !L.some(l => l.site === s.id && l.src === 'ad' && l.kw === k && kday(l.ts) >= r14.from))
      .sort((a, b) => kw[b] - kw[a]).slice(0, 2)
      .forEach(k => out.push(['warn', `${s.name}: '${k}' 키워드에 최근 14일 광고비 ${won(kw[k])}을 썼는데 문의가 없어요.`, `#exposure?site=${s.id}`, '키워드 보기']));
    const miss = CHECKS.filter(([k]) => !(s.checks || {})[k]).length;
    if (miss) out.push(['info', `${s.name}: 법규 점검표 ${miss}개가 비어 있어요.`, `#sites?id=${s.id}`, '점검표 열기']);
  });
  const nw = L.filter(l => l.site !== '_agency' && l.status === 'new').length;
  if (nw) out.push(['info', `확인하지 않은 새 가맹 문의가 ${nw}건 있어요.`, '#leads?status=new', '문의함']);
  const ag = L.filter(l => l.site === '_agency' && l.status === 'new').length;
  if (ag) out.push(['info', `광고 수주 문의가 ${ag}건 새로 들어왔어요.`, '#agency', '광고 문의']);
  const ret = S.data.retention || 365;
  const soon = L.filter(l => l.name !== '(파기)' && !['contract', 'open'].includes(l.status) && l.ts < now - (ret - 30) * D).length;
  if (soon) out.push(['info', `30일 안에 개인정보가 자동으로 지워질 문의가 ${soon}건 있어요 (보관 ${ret}일).`, '#leads?status=all', '문의함']);
  const rank = { bad: 0, warn: 1, info: 2 };
  return out.sort((a, b) => rank[a[0]] - rank[b[0]]);
}
const ICON = { bad: '!', warn: '!', info: 'i' };
const alertItem = ([lv, msg, href, act]) => `<li class="alert ${lv}"><span class="ic" aria-hidden="true">${ICON[lv]}</span><p><span class="sr">${lv === 'bad' ? '긴급' : lv === 'warn' ? '주의' : '안내'}: </span>${esc(msg)}<a href="${esc(href)}">${esc(act)}</a></p></li>`;
// 급한 것 4개만 펼치고 나머지는 접는다
const alertList = list => (list.length ? `<ul class="alerts">${list.slice(0, 4).map(alertItem).join('')}</ul>${list.length > 4 ? `<details class="more"><summary class="btn sm">알림 ${list.length - 4}개 더 보기</summary><ul class="alerts" style="margin-top:8px">${list.slice(4).map(alertItem).join('')}</ul></details>` : ''}` : '');

/* ---------- 그래프 (한 색, 마우스를 올리면 값) ---------- */
const niceMax = v => { if (v <= 4) return 4; const p = 10 ** Math.floor(Math.log10(v)); return [1, 2, 2.5, 5, 10].map(m => m * p).find(m => m >= v); };
const pending = [];
function chart(kind, days, vals, label, unit) {
  const id = 'c' + Math.random().toString(36).slice(2, 8);
  pending.push(() => drawChart($('#' + id), kind, days, vals, label, unit));
  return `<div class="chart" id="${id}"></div>`;
}
function drawChart(el, kind, days, vals, label, unit) {
  if (!el) return;
  const W = Math.max(260, el.clientWidth), H = kind === 'bar' ? 150 : 210, P = { l: 34, r: 8, t: 10, b: 24 };
  const max = niceMax(Math.max(...vals, 1)), n = days.length, iw = W - P.l - P.r, ih = H - P.t - P.b;
  const step = iw / n;
  const x = i => (kind === 'bar' ? P.l + step * i + step / 2 : P.l + (n === 1 ? iw / 2 : i * iw / (n - 1)));
  const y = v => P.t + ih * (1 - v / max);
  const grid = [0, max / 2, max].map(v => `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${P.l - 6}" y="${y(v) + 4}" text-anchor="end">${fmt(v)}</text>`).join('');
  const xl = [...new Set([0, Math.floor((n - 1) / 2), n - 1])].map(i => `<text class="ax" x="${x(i)}" y="${H - 6}" text-anchor="${i === 0 && kind !== 'bar' ? 'start' : i === n - 1 && kind !== 'bar' ? 'end' : 'middle'}">${md(days[i])}</text>`).join('');
  let marks = '';
  if (kind === 'line') {
    const pts = vals.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`);
    marks = `<path class="ar" d="M${pts[0]} L${pts.join(' L')} L${x(n - 1)},${y(0)} L${x(0)},${y(0)}Z"/><path class="ln" d="M${pts.join(' L')}"/><line class="cross" y1="${P.t}" y2="${y(0)}" visibility="hidden"/><circle class="dot" r="5" visibility="hidden"/>`;
  } else {
    const bw = Math.max(2, step - 2); // 막대 사이 2px
    marks = vals.map((v, i) => {
      if (!v) return '';
      const x0 = x(i) - bw / 2, y0 = y(v), r = Math.min(4, bw / 2, y(0) - y0);
      return `<path class="bar" data-i="${i}" d="M${x0},${y(0)} V${y0 + r} Q${x0},${y0} ${x0 + r},${y0} H${x0 + bw - r} Q${x0 + bw},${y0} ${x0 + bw},${y0 + r} V${y(0)} Z"/>`;
    }).join('');
  }
  const total = vals.reduce((a, b) => a + b, 0);
  el.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="${esc(label)} ${md(days[0])}부터 ${md(days[n - 1])}까지, 합계 ${fmt(total)}${unit}, 하루 최고 ${fmt(Math.max(...vals))}${unit}"><g class="grid">${grid}</g>${marks}${xl}<rect x="${P.l}" y="0" width="${iw}" height="${H}" fill="transparent"/></svg><div class="tip" hidden></div>`;
  const svg = $('svg', el), tip = $('.tip', el);
  const show = e => {
    const b = svg.getBoundingClientRect(), mx = e.clientX - b.left;
    const i = Math.max(0, Math.min(n - 1, kind === 'bar' ? Math.floor((mx - P.l) / step) : Math.round((mx - P.l) / (iw / Math.max(1, n - 1)))));
    tip.hidden = false;
    tip.innerHTML = `${longDay(days[i])} <b>${esc(label)} ${fmt(vals[i])}${unit}</b>`;
    tip.style.left = Math.min(Math.max(x(i), 70), W - 70) + 'px';
    tip.style.top = y(vals[i]) + 'px';
    if (kind === 'line') {
      const c = $('.cross', svg), d = $('.dot', svg);
      c.setAttribute('x1', x(i)); c.setAttribute('x2', x(i)); c.setAttribute('visibility', 'visible');
      d.setAttribute('cx', x(i)); d.setAttribute('cy', y(vals[i])); d.setAttribute('visibility', 'visible');
    } else $$('.bar', svg).forEach(p => p.classList.toggle('hl', +p.dataset.i === i));
  };
  svg.addEventListener('pointermove', show);
  svg.addEventListener('pointerleave', () => { tip.hidden = true; $$('.cross,.dot', svg).forEach(z => z.setAttribute('visibility', 'hidden')); $$('.bar', svg).forEach(p => p.classList.remove('hl')); });
}
const spark = vals => { const m = Math.max(...vals, 1), w = 90, h = 24; return `<svg class="spark" width="${w}" height="${h}" aria-hidden="true"><polyline fill="none" stroke="var(--brand)" stroke-width="1.5" points="${vals.map((v, i) => `${(i * w / Math.max(1, vals.length - 1)).toFixed(1)},${(h - 2 - v / m * (h - 4)).toFixed(1)}`).join(' ')}"/></svg>`; };
const hbars = (items, max) => { const m = max || Math.max(...items.map(i => i.v), 1); return `<div class="hbars">${items.map(i => `<div class="hbar"><span>${esc(i.label)}</span><i style="width:${(i.v / m * 100).toFixed(1)}%"></i><em><b>${fmt(i.v)}</b>${i.note ? ' · ' + esc(i.note) : ''}</em></div>`).join('')}</div>`; };
const dayTable = (r, cols) => `<details class="no-print"><summary class="btn sm">표로 보기</summary><div class="tw"><table><thead><tr><th>날짜</th>${cols.map(c => `<th class="n">${esc(c[0])}</th>`).join('')}</tr></thead><tbody>${r.days.map((d, i) => `<tr><td>${longDay(d)}</td>${cols.map(c => `<td class="n">${fmt(c[1][i])}</td>`).join('')}</tr>`).reverse().join('')}</tbody></table></div></details>`;

/* ---------- 공통 조각 ---------- */
const siteSelect = (name, cur, all = true) => `<select name="${name}" aria-label="업체 고르기">${all ? `<option value="all">전체 업체</option>` : ''}${sites().map(s => `<option value="${esc(s.id)}" ${s.id === cur ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>`;
const periodBtns = (cur, opts = ['7', '30', 'month', 'prev']) => `<div class="row" role="group" aria-label="기간">${opts.map(p => `<button class="btn sm" type="button" data-period="${p}" aria-pressed="${p === cur}">${range(p).label}</button>`).join('')}</div>`;
function delta(cur, prev, lowerBetter) {
  if (!prev) return '<small>비교할 지난 기간 기록 없음</small>';
  const c = (cur - prev) / prev * 100;
  if (Math.abs(c) < 0.5) return '<small>지난 기간과 같음</small>';
  const good = lowerBetter ? c < 0 : c > 0;
  return `<small class="${good ? 'up' : 'down'}">지난 기간보다 ${c > 0 ? '+' : ''}${c.toFixed(0)}%</small>`;
}
const kpi = (label, val, d) => `<div class="kpi"><span>${esc(label)}</span><b>${val}</b>${d || ''}</div>`;
const pill = (st, ag) => `<span class="pill ${st}">${(ag ? ST_AG : ST)[st] || st}</span>`;
const qs = () => new URLSearchParams(location.hash.split('?')[1] || '');
const go = (route, params) => { const p = new URLSearchParams(params); location.hash = route + (p.toString() ? '?' + p : ''); };
const setQ = patch => { const p = qs(); Object.entries(patch).forEach(([k, v]) => (v === '' || v == null ? p.delete(k) : p.set(k, v))); go(location.hash.slice(1).split('?')[0] || 'home', p); };

/* ---------- 현황 ---------- */
function vHome() {
  const p = qs().get('p') || '30', r = range(p), pr = prevOf(r), ids = allIds();
  const st = stats(ids, r), ps = stats(ids, pr);
  const recent = S.data.leads.filter(l => l.site !== '_agency').slice(0, 7);
  return `<div class="top"><div><h1>현황</h1><p class="hint">관리 중인 가맹 사이트 ${sites().length}곳, ${r.label} (${md(r.from)}~${md(r.to)})</p></div>${periodBtns(p)}</div>
  ${alertList(alerts())}
  <div class="kpis">
    ${kpi('순방문', fmt(st.uv), delta(st.uv, ps.uv))}
    ${kpi('가맹 문의', fmt(st.leads) + '건', delta(st.leads, ps.leads))}
    ${kpi('문의 전환율', pct(st.leads, st.uv), '<small>순방문 중 문의 남긴 비율</small>')}
    ${kpi('광고비', wonS(st.cost), delta(st.cost, ps.cost, true))}
    ${kpi('문의 1건당 광고비', st.adLeads ? wonS(st.cost / st.adLeads) : '-', st.adLeads && ps.adLeads ? delta(st.cost / st.adLeads, ps.cost / ps.adLeads, true) : '<small>광고로 온 문의 기준</small>')}
    ${kpi('계약', fmt(st.contract) + '건', `<small>이 기간 문의 중 · 오픈 ${st.open}건</small>`)}
  </div>
  <section class="panel"><h2>업체별</h2><div class="tw"><table><thead><tr><th>브랜드</th><th>순방문</th><th class="n">문의</th><th class="n">전환율</th><th class="n">광고비</th><th class="n">문의당 광고비</th><th class="n">미연락</th><th class="n">계약</th></tr></thead><tbody>
  ${sites().map(s => { const x = stats([s.id], r), late = S.data.leads.filter(l => l.site === s.id && isLate(l)).length;
    return `<tr class="click" data-href="#traffic?site=${esc(s.id)}&p=${p === 'month' || p === 'prev' ? '30' : p}" tabindex="0"><td><b>${esc(s.name)}</b> <span class="pill">${SITE_ST[s.status] || ''}</span><br><span class="muted">${esc(s.industry)}</span></td>
    <td><div class="row">${spark(perDay(x, r, 'uv'))}<span>${fmt(x.uv)}</span></div></td><td class="n">${fmt(x.leads)}</td><td class="n">${pct(x.leads, x.uv)}</td><td class="n">${won(x.cost)}</td>
    <td class="n">${x.adLeads ? won(x.cost / x.adLeads) : '-'}</td><td class="n">${late ? `<span class="tag">${late}건</span>` : '0'}</td><td class="n">${x.contract}</td></tr>`; }).join('')}
  </tbody></table></div></section>
  <div class="grid2">
    <section class="panel"><h2>최근 가맹 문의</h2><div class="tw"><table><tbody>${recent.map(l => `<tr class="click" data-href="#leads?id=${esc(l.id)}" tabindex="0"><td>${pill(l.status)}</td><td><b>${esc(maskName(l.name))}</b> <span class="muted">${esc(siteName(l.site))}</span><br><span class="muted">${SRC[l.src] || ''}${l.kw ? ` '${esc(l.kw)}'` : ''}</span></td><td class="n muted">${when(l.ts)}</td></tr>`).join('') || '<tr><td class="muted">아직 문의가 없어요.</td></tr>'}</tbody></table></div><p><a href="#leads">문의함 전체 보기</a></p></section>
    <section class="panel funnel"><h2>문의가 계약까지 간 단계</h2><p class="hint" style="margin:-6px 0 14px">${r.label}에 들어온 문의 ${st.leads}건 기준</p>${hbars([{ label: '문의', v: st.leads }, { label: '상담 이상', v: st.talk, note: pct(st.talk, st.leads) }, { label: '미팅 이상', v: st.meet, note: pct(st.meet, st.leads) }, { label: '계약', v: st.contract, note: pct(st.contract, st.leads) }, { label: '오픈', v: st.open }], st.leads)}</section>
  </div>`;
}

/* ---------- 문의함 (가맹 문의, 광고 수주 문의 함께 사용) ---------- */
function vLeads(agency) {
  const q = qs(), ag = !!agency;
  const fSite = ag ? '_agency' : q.get('site') || 'all', fSt = q.get('status') || 'active', fQ = (q.get('q') || '').trim(), fP = q.get('p') || 'all';
  const from = fP === 'all' ? '' : range(fP).from;
  const list = S.data.leads.filter(l => (ag ? l.site === '_agency' : l.site !== '_agency' && (fSite === 'all' || l.site === fSite)))
    .filter(l => fSt === 'all' ? true : fSt === 'active' ? ['new', 'sent', 'contacted', 'meeting'].includes(l.status) : fSt === 'late' ? isLate(l) : l.status === fSt)
    .filter(l => !from || kday(l.ts) >= from)
    .filter(l => !fQ || String(l.name).includes(fQ) || String(l.phone).endsWith(fQ.replace(/\D/g, '') || '@'));
  const sel = S.data.leads.find(l => l.id === q.get('id'));
  const X = ag ? (l, k) => esc((l.extra || {})[k] || '-') : null;
  return `<div class="top"><div><h1>${ag ? '광고 수주 문의' : '문의함'}</h1><p class="hint">${ag ? '회사 사이트로 들어온 본사들의 광고 문의예요.' : '가맹 사이트에서 들어온 창업 문의예요. 연락처는 가려 보이고, 필요할 때만 엽니다.'}</p></div>
    <div class="row no-print"><button class="btn" type="button" id="csv">엑셀로 내보내기 (${list.length}건)</button></div></div>
  <form class="panel row no-print" id="lf" role="search">
    ${ag ? '' : siteSelect('site', fSite)}
    <select name="status" aria-label="처리 단계"><option value="active">처리 중 (새 문의~미팅)</option><option value="late">하루 넘게 미연락</option><option value="all">전체</option>${FLOW.map(s => `<option value="${s}">${(ag ? ST_AG : ST)[s]}</option>`).join('')}</select>
    <select name="p" aria-label="기간"><option value="all">전체 기간</option><option value="7">최근 7일</option><option value="30">최근 30일</option><option value="90">최근 90일</option></select>
    <input type="text" name="q" value="${esc(fQ)}" placeholder="이름 또는 번호 끝 4자리" aria-label="검색">
    <button class="btn" type="submit">찾기</button>
  </form>
  <div class="split"><section class="panel"><div class="tw"><table><thead><tr><th>접수</th>${ag ? '<th>브랜드</th><th>담당자</th><th>가맹점 수</th><th>정보공개서</th><th>월 예산</th>' : '<th>브랜드</th><th>이름</th><th>연락처</th><th>지역</th><th>유입</th>'}<th>단계</th></tr></thead><tbody>
    ${list.slice(0, 300).map(l => `<tr class="click ${sel && sel.id === l.id ? 'sel' : ''}" data-id="${esc(l.id)}" tabindex="0"><td class="muted" title="${esc(fullTime(l.ts))}">${when(l.ts)}</td>
      ${ag ? `<td><b>${X(l, '브랜드')}</b></td><td>${esc(maskName(l.name))}</td><td>${X(l, '가맹점 수')}</td><td>${X(l, '정보공개서')}</td><td>${X(l, '월 광고 예산')}</td>`
        : `<td>${esc(siteName(l.site))}</td><td><b>${esc(maskName(l.name))}</b>${l.dup ? '<span class="tag">중복</span>' : ''}</td><td>${esc(maskTel(l.phone))}</td><td>${esc(l.region || '-')}</td><td>${SRC[l.src] || ''}${l.kw ? `<br><span class="muted">${esc(l.kw)}</span>` : ''}</td>`}
      <td>${pill(l.status, ag)}${isLate(l) ? '<span class="tag">미연락</span>' : ''}</td></tr>`).join('') || `<tr><td colspan="7" class="muted">조건에 맞는 문의가 없어요. 위에서 단계나 기간을 바꿔 보세요.</td></tr>`}
  </tbody></table></div>${list.length > 300 ? '<p class="hint">최근 300건만 보여요. 기간을 좁혀 보세요.</p>' : ''}</section>
  ${sel ? detail(sel, ag) : `<section class="panel detail muted" style="position:static">왼쪽에서 문의를 누르면 자세한 내용과 처리 단계가 여기 보여요.</section>`}</div>`;
}
function detail(l, ag) {
  const shown = S.reveal[l.id], digits = String(l.phone).replace(/\D/g, '');
  const ex = Object.entries(l.extra || {});
  return `<section class="panel detail" aria-label="문의 상세"><div class="row" style="justify-content:space-between"><h2>${esc(maskName(l.name))} <span class="muted" style="font-weight:500">${esc(siteName(l.site))}</span></h2><button class="btn sm close" type="button" data-close>닫기</button></div>
    <dl><dt>접수</dt><dd>${esc(fullTime(l.ts))}</dd>
    <dt>연락처</dt><dd>${shown ? `<a href="tel:${digits}">${esc(telFmt(l.phone))}</a>` : `${esc(maskTel(l.phone))} <button class="btn sm" type="button" data-reveal="${esc(l.id)}">번호 보기</button>`}</dd>
    ${ag ? '' : `<dt>이름</dt><dd>${shown ? esc(l.name) : esc(maskName(l.name))}</dd><dt>지역</dt><dd>${esc(l.region || '-')}</dd>`}
    ${ex.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}
    <dt>유입</dt><dd>${SRC[l.src] || '-'}${l.kw ? ` · 키워드 '${esc(l.kw)}'` : ''} · ${l.dev === 'm' ? '모바일' : 'PC'}</dd>
    <dt>동의</dt><dd>${esc(l.consent || '-')}</dd>
    ${l.dup ? '<dt>중복</dt><dd><span class="tag">최근 30일 안 같은 번호 문의 있음</span></dd>' : ''}</dl>
    <h2 style="font-size:14px">처리 단계</h2>
    <div class="steps" role="group" aria-label="처리 단계 바꾸기">${FLOW.map(s => `<button class="btn sm" type="button" data-st="${s}" aria-pressed="${l.status === s}">${(ag ? ST_AG : ST)[s]}</button>`).join('')}</div>
    ${ag ? '' : `<label class="row" style="margin-bottom:12px"><input type="checkbox" data-contacted ${l.contactedAt ? 'checked' : ''}> 본사가 연락함 ${l.contactedAt ? `<span class="muted">(${esc(fullTime(l.contactedAt))}, 접수 후 ${((l.contactedAt - l.ts) / 36e5).toFixed(1)}시간)</span>` : ''}</label>`}
    <label class="f">메모<textarea data-memo maxlength="1000" placeholder="통화 내용, 본사 전달 내용 등">${esc(l.memo)}</textarea></label>
    <div class="row" style="margin-top:8px"><button class="btn pri" type="button" data-savememo>메모 저장</button><span class="muted" id="saved" role="status"></span></div>
  </section>`;
}
function bindLeads(agency) {
  const f = $('#lf');
  if (f) {
    const q = qs();
    ['status', 'p'].forEach(k => { if (q.get(k)) f.elements[k].value = q.get(k); });
    f.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(f); setQ({ site: d.get('site'), status: d.get('status'), p: d.get('p'), q: d.get('q'), id: '' }); });
    $$('select', f).forEach(s => s.addEventListener('change', () => f.requestSubmit()));
  }
  $$('tr[data-id]').forEach(tr => { const open = () => setQ({ id: tr.dataset.id }); tr.addEventListener('click', open); tr.addEventListener('keydown', e => { if (e.key === 'Enter') open(); }); });
  const id = qs().get('id'), l = S.data.leads.find(x => x.id === id);
  $('#csv') && $('#csv').addEventListener('click', () => exportCsv(agency));
  if (!l) return;
  const save = async (patch, msg) => {
    try { await API.setLead(l.id, patch); Object.assign(l, patch.status ? { status: patch.status, statusAt: Date.now() } : {}, patch.memo !== undefined ? { memo: patch.memo } : {}, patch.contacted !== undefined ? { contactedAt: patch.contacted ? Date.now() : '' } : {}); render(); const s = $('#saved'); if (s) s.textContent = msg; }
    catch (e) { toast('저장하지 못했어요', errMsg(e)); }
  };
  $$('[data-st]').forEach(b => b.addEventListener('click', () => save({ status: b.dataset.st }, '단계를 바꿨어요.')));
  const c = $('[data-contacted]'); if (c) c.addEventListener('change', () => save({ contacted: c.checked }, '저장했어요.'));
  $('[data-savememo]').addEventListener('click', () => save({ memo: $('[data-memo]').value }, '메모를 저장했어요.'));
  const rv = $('[data-reveal]'); if (rv) rv.addEventListener('click', () => { S.reveal[l.id] = 1; render(); });
  const cl = $('[data-close]'); if (cl) cl.addEventListener('click', () => setQ({ id: '' }));
}
function exportCsv(agency) {
  if (!confirm('이름과 연락처가 들어간 파일이에요. 해당 본사 담당자에게만 보내고, 다 쓰면 지워 주세요. 내보낼까요?')) return;
  const ag = agency, q = qs(), fSite = q.get('site') || 'all';
  const list = S.data.leads.filter(l => (ag ? l.site === '_agency' : l.site !== '_agency' && (fSite === 'all' || l.site === fSite)));
  const keys = [...new Set(list.flatMap(l => Object.keys(l.extra || {})))];
  const head = ['번호', '접수', '브랜드', '이름', '연락처', '지역', ...keys, '유입', '키워드', '단계', '본사 연락', '메모'];
  const rows = list.map(l => [l.id, new Date(l.ts).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }), siteName(l.site), l.name, telFmt(l.phone), l.region, ...keys.map(k => (l.extra || {})[k] || ''), SRC[l.src] || '', l.kw, (ag ? ST_AG : ST)[l.status], l.contactedAt ? new Date(l.contactedAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) : '', l.memo]);
  // 엑셀이 수식으로 읽지 않게 = + - @ 로 시작하는 칸은 앞에 ' 를 붙인다
  const cell = v => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const blob = new Blob(['﻿' + [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `${ag ? '광고문의' : '가맹문의'}_${fSite}_${today()}.csv` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------- 유입 ---------- */
function vTraffic() {
  const q = qs(), site = q.get('site') || 'all', p = q.get('p') || '30', r = range(p), ids = site === 'all' ? allIds() : [site];
  const st = stats(ids, r), ps = stats(ids, prevOf(r));
  const src = {}; st.daily.forEach(x => Object.entries(x.src || {}).forEach(([k, v]) => { src[k] = (src[k] || 0) + v; }));
  const srcItems = Object.keys(SRC).filter(k => src[k]).sort((a, b) => src[b] - src[a]).map(k => { const nl = st.list.filter(l => l.src === k).length; return { label: SRC[k], v: src[k], note: `문의 ${nl}건, ${pct(nl, src[k])}` }; });
  const uv = perDay(st, r, 'uv'), ld = leadsPerDay(st, r);
  return `<div class="top"><div><h1>유입</h1><p class="hint">사이트에 붙인 추적 코드가 센 방문이에요. 순방문은 같은 사람이 하루에 여러 번 와도 1명으로 셉니다.</p></div>
    <div class="row">${siteSelect('site', site)}${periodBtns(p, ['7', '30', '90'])}</div></div>
  <div class="kpis">
    ${kpi('순방문', fmt(st.uv), delta(st.uv, ps.uv))}${kpi('페이지 조회', fmt(st.view))}${kpi('문의', fmt(st.leads) + '건', delta(st.leads, ps.leads))}
    ${kpi('문의 전환율', pct(st.leads, st.uv))}${kpi('전화 버튼', fmt(st.call) + '번')}${kpi('카톡 버튼', fmt(st.kakao) + '번')}${kpi('모바일 비율', pct(st.mobile, st.view))}
  </div>
  <section class="panel"><h2>하루 순방문</h2>${chart('line', r.days, uv, '순방문', '명')}</section>
  <section class="panel"><h2>하루 문의</h2>${chart('bar', r.days, ld, '문의', '건')}${dayTable(r, [['순방문', uv], ['문의', ld]])}</section>
  <div class="grid2">
    <section class="panel"><h2>어디서 왔나</h2><p class="hint" style="margin:-6px 0 14px">페이지 조회 기준, 옆은 그 경로로 온 문의</p>${srcItems.length ? hbars(srcItems) : '<p class="muted">아직 기록이 없어요.</p>'}</section>
    <section class="panel funnel"><h2>방문에서 계약까지</h2><p class="hint" style="margin:-6px 0 14px">어느 단계에서 많이 빠지는지 봅니다</p>${hbars([{ label: '순방문', v: st.uv }, { label: '폼 입력 시작', v: st.start, note: pct(st.start, st.uv) }, { label: '문의', v: st.leads, note: pct(st.leads, st.uv) }, { label: '상담 이상', v: st.talk, note: pct(st.talk, st.leads) + ' (문의 대비)' }, { label: '계약', v: st.contract }], st.uv)}</section>
  </div>`;
}

/* ---------- 노출 (광고 성과·검색 순위) ---------- */
function vExposure() {
  const q = qs(), site = q.get('site') || allIds()[0] || 'all', p = q.get('p') || '30', r = range(p), ids = site === 'all' ? allIds() : [site];
  const st = stats(ids, r), ps = stats(ids, prevOf(r));
  const kw = {};
  st.ads.forEach(a => { const o = kw[a.kw] || (kw[a.kw] = { kw: a.kw, imp: 0, clk: 0, cost: 0, rw: 0 }); o.imp += +a.imp || 0; o.clk += +a.clk || 0; o.cost += +a.cost || 0; o.rw += (+a.rank || 0) * (+a.imp || 0); });
  const rows = Object.values(kw).map(o => ({ ...o, leads: st.list.filter(l => l.src === 'ad' && l.kw === o.kw).length }));
  const key = S.sort;
  rows.sort((a, b) => (key === 'kw' ? a.kw.localeCompare(b.kw) : key === 'cpl' ? (a.leads ? a.cost / a.leads : 1e12) - (b.leads ? b.cost / b.leads : 1e12) : b[key] - a[key]));
  const rk = S.data.ranks.filter(x => ids.includes(x.site)).sort((a, b) => (a.d < b.d ? 1 : -1));
  const latest = {};
  rk.forEach(x => { const k = x.site + '|' + x.kw + '|' + x.where; (latest[k] = latest[k] || []).push(x); });
  const th = (k, label) => `<th class="n"><button class="btn sm" type="button" data-sort="${k}" aria-pressed="${key === k}">${label}</button></th>`;
  return `<div class="top"><div><h1>노출</h1><p class="hint">네이버 광고 보고서를 붙여 넣고, 검색 순위를 기록하면 문의와 이어서 봅니다.</p></div>
    <div class="row">${siteSelect('site', site)}${periodBtns(p, ['7', '30', '90'])}</div></div>
  <div class="kpis">
    ${kpi('광고 노출', fmt(st.imp), delta(st.imp, ps.imp))}${kpi('클릭', fmt(st.clk), delta(st.clk, ps.clk))}${kpi('클릭률', pct(st.clk, st.imp))}
    ${kpi('광고비', wonS(st.cost), delta(st.cost, ps.cost, true))}${kpi('평균 노출 순위', st.imp ? (st.rankW / st.imp).toFixed(1) + '위' : '-')}
    ${kpi('광고로 온 문의', fmt(st.adLeads) + '건')}${kpi('문의 1건당 광고비', st.adLeads ? wonS(st.cost / st.adLeads) : '-')}
  </div>
  <section class="panel"><h2>키워드별 성과</h2><div class="tw"><table><thead><tr><th><button class="btn sm" type="button" data-sort="kw" aria-pressed="${key === 'kw'}">키워드</button></th>${th('imp', '노출')}${th('clk', '클릭')}<th class="n">클릭률</th>${th('cost', '광고비')}<th class="n">평균 순위</th>${th('leads', '문의')}${th('cpl', '문의당 광고비')}</tr></thead><tbody>
    ${rows.map(o => `<tr><td><b>${esc(o.kw)}</b>${o.cost >= 50000 && !o.leads ? '<span class="tag">문의 없음</span>' : ''}</td><td class="n">${fmt(o.imp)}</td><td class="n">${fmt(o.clk)}</td><td class="n">${pct(o.clk, o.imp)}</td><td class="n">${won(o.cost)}</td><td class="n">${o.imp ? (o.rw / o.imp).toFixed(1) : '-'}</td><td class="n">${o.leads}</td><td class="n">${o.leads ? won(o.cost / o.leads) : '-'}</td></tr>`).join('') || '<tr><td colspan="8" class="muted">이 기간 광고 기록이 없어요. 아래에서 네이버 광고 보고서를 붙여 넣으세요.</td></tr>'}
  </tbody></table></div><p class="hint">문의 수는 사이트 추적 코드가 받은 키워드로 셉니다. 네이버 광고에서 '자동 추적 URL'을 켜 두어야 키워드가 잡혀요(설정 이름은 광고 관리 화면에서 확인 필요).</p></section>
  <div class="grid2">
    <section class="panel"><h2>검색 순위 기록</h2><div class="tw"><table><thead><tr><th>키워드</th><th>위치</th><th class="n">최근</th><th class="n">지난번</th><th>기록일</th></tr></thead><tbody>
      ${Object.values(latest).map(a => { const [c, b] = a; const ch = b && c.rank && b.rank ? b.rank - c.rank : 0; return `<tr><td>${esc(c.kw)}${site === 'all' ? ` <span class="muted">${esc(siteName(c.site))}</span>` : ''}</td><td>${WHERE[c.where] || ''}</td><td class="n"><b>${c.rank || '-'}위</b> ${ch ? `<small class="${ch > 0 ? 'up' : 'down'}">${ch > 0 ? '▲' + ch : '▼' + -ch}</small>` : ''}</td><td class="n">${b ? (b.rank || '-') + '위' : '-'}</td><td class="muted">${md(c.d)}</td></tr>`; }).join('') || '<tr><td colspan="5" class="muted">아직 기록이 없어요.</td></tr>'}
    </tbody></table></div>
    <form id="rankf" class="form no-print" style="margin-top:14px"><label class="f">날짜<input type="date" name="d" value="${today()}" required></label><label class="f">업체${siteSelect('s', site, false)}</label><label class="f">키워드<input type="text" name="kw" maxlength="60" required></label><label class="f">위치<select name="where">${Object.entries(WHERE).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label><label class="f">순위<input type="number" name="rank" min="1" max="1000" required></label><div class="row" style="align-items:flex-end"><button class="btn pri">순위 기록</button></div></form><p class="err" id="rankerr" role="alert"></p></section>
    <section class="panel no-print"><h2>광고 보고서 붙여 넣기</h2><p class="hint" style="margin:-6px 0 10px">네이버 광고 보고서를 엑셀로 열어 표를 통째로 복사해 붙여 넣으세요. 첫 줄에 '키워드, 노출수, 클릭수, 총비용' 같은 제목이 있어야 해요.</p>
      <form id="adsf"><div class="form"><label class="f">업체${siteSelect('s', site, false)}</label><label class="f">날짜 칸이 없을 때 쓸 날짜<input type="date" name="d" value="${addDays(today(), -1)}"></label></div>
      <label class="f" style="margin-top:10px">보고서 내용<textarea name="txt" placeholder="일별	키워드	노출수	클릭수	총비용(VAT포함,원)	평균노출순위"></textarea></label>
      <div class="row" style="margin-top:8px"><button class="btn" type="submit">미리 보기</button>${S.adsPreview ? `<button class="btn pri" type="button" id="adsgo">${S.adsPreview.length}줄 가져오기</button>` : ''}</div></form>
      <p class="err" id="adserr" role="alert"></p>
      ${S.adsPreview ? `<div class="tw"><table><thead><tr><th>날짜</th><th>키워드</th><th class="n">노출</th><th class="n">클릭</th><th class="n">비용</th><th class="n">순위</th></tr></thead><tbody>${S.adsPreview.slice(0, 6).map(a => `<tr><td>${esc(a.d)}</td><td>${esc(a.kw)}</td><td class="n">${fmt(a.imp)}</td><td class="n">${fmt(a.clk)}</td><td class="n">${won(a.cost)}</td><td class="n">${a.rank === '' ? '-' : esc(a.rank)}</td></tr>`).join('')}</tbody></table></div>${S.adsPreview.length > 6 ? `<p class="hint">그 밖에 ${S.adsPreview.length - 6}줄</p>` : ''}` : ''}
    </section>
  </div>`;
}
// 붙여 넣은 표 읽기: 탭 또는 쉼표, 큰따옴표 칸 지원
function parseTable(txt) {
  const lines = txt.replace(/\r/g, '').split('\n').filter(x => x.trim());
  const sep = lines.some(x => x.includes('\t')) ? '\t' : ',';
  return lines.map(line => { const out = []; let cur = '', q = false; for (let i = 0; i < line.length; i++) { const c = line[i]; if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; } else if (c === '"') q = true; else if (c === sep) { out.push(cur); cur = ''; } else cur += c; } out.push(cur); return out.map(s => s.trim()); });
}
function parseAds(txt, site, fallbackDay) {
  const t = parseTable(txt);
  const hi = t.findIndex(r => r.some(c => /키워드/.test(c)));
  if (hi < 0) throw new Error("첫 줄에서 '키워드' 칸을 찾지 못했어요.");
  const h = t[hi], col = re => h.findIndex(c => re.test(c.replace(/\s/g, '')));
  const c = { d: col(/^(일별|날짜|일자|기간|date)/i), kw: col(/키워드/), imp: col(/노출수|^노출$/), clk: col(/클릭수|^클릭$/), cost: col(/총비용|비용/), rank: col(/평균노출순위|순위/) };
  if (c.imp < 0 || c.clk < 0 || c.cost < 0) throw new Error("'노출수, 클릭수, 총비용' 칸이 모두 있어야 해요.");
  const n = v => Number(String(v || '').replace(/[^\d.]/g, '')) || 0;
  const day = v => { const m = String(v || '').match(/(\d{4})[.\-/년 ]+(\d{1,2})[.\-/월 ]+(\d{1,2})/); return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : ''; };
  return t.slice(hi + 1).filter(r => r[c.kw] && !/합계|총계|전체/.test(r[c.kw]))
    .map(r => ({ d: c.d >= 0 ? day(r[c.d]) || fallbackDay : fallbackDay, s: site, kw: r[c.kw].slice(0, 60), imp: n(r[c.imp]), clk: n(r[c.clk]), cost: n(r[c.cost]), rank: c.rank >= 0 && r[c.rank] !== '' && r[c.rank] !== '-' ? n(r[c.rank]) : '' }))
    .filter(r => /^\d{4}-\d{2}-\d{2}$/.test(r.d));
}
console.assert(parseAds('일별\t키워드\t노출수\t클릭수\t총비용(VAT포함,원)\t평균노출순위\n2026.12.01.\t솥밥 창업\t1,200\t30\t"45,000"\t2.3\n합계\t\t1200\t30\t45000\t', 'x', '2026-12-02').length === 1, 'parseAds');
console.assert(parseAds('키워드,노출수,클릭수,총비용\n"a,b",10,1,"1,000"', 'x', '2026-12-02')[0].cost === 1000, 'parseAds csv');
function bindExposure() {
  $$('[data-sort]').forEach(b => b.addEventListener('click', () => { S.sort = b.dataset.sort; render(); }));
  const af = $('#adsf');
  af.addEventListener('submit', e => {
    e.preventDefault(); const d = new FormData(af);
    try { S.adsPreview = parseAds(d.get('txt'), d.get('s'), d.get('d')); if (!S.adsPreview.length) throw new Error('가져올 줄이 없어요. 날짜를 확인하세요.'); S.adsText = d.get('txt'); render(); }
    catch (err) { S.adsPreview = null; $('#adserr').textContent = err.message; }
  });
  if (S.adsText) af.elements.txt.value = S.adsText;
  const go2 = $('#adsgo');
  if (go2) go2.addEventListener('click', async () => {
    try { const r = await API.importAds(S.adsPreview); toast('광고 성과를 가져왔어요', `${r.added}줄 반영${r.skipped ? `, ${r.skipped}줄 건너뜀` : ''}`); S.adsPreview = null; S.adsText = ''; await refresh(); }
    catch (err) { $('#adserr').textContent = errMsg(err); }
  });
  const rf = $('#rankf');
  rf.addEventListener('submit', async e => {
    e.preventDefault(); const d = new FormData(rf), rank = +d.get('rank');
    if (!d.get('kw').trim() || !(rank >= 1)) { $('#rankerr').textContent = '키워드와 순위를 적어 주세요.'; return; }
    try { await API.addRank({ d: d.get('d'), s: d.get('s'), kw: d.get('kw').trim(), where: d.get('where'), rank }); await refresh(); toast('순위를 기록했어요', `${d.get('kw')} ${rank}위`); }
    catch (err) { $('#rankerr').textContent = errMsg(err); }
  });
}

/* ---------- 업체 ---------- */
function vSites() {
  const id = qs().get('id'), s = id === 'new' ? { id: '', status: 'pilot', checks: {} } : sites().find(x => x.id === id);
  return `<div class="top"><div><h1>업체</h1><p class="hint">관리 중인 가맹 사이트와 법규 점검표예요.</p></div><a class="btn pri" href="#sites?id=new">업체 추가</a></div>
  <section class="panel"><div class="tw"><table><thead><tr><th>브랜드</th><th>업종</th><th>상태</th><th>계약 시작</th><th class="n">월 운영비</th><th>점검표</th><th>정보공개서 확인</th></tr></thead><tbody>
  ${sites().map(x => { const done = CHECKS.filter(([k]) => (x.checks || {})[k]).length; return `<tr class="click ${x.id === id ? 'sel' : ''}" data-href="#sites?id=${esc(x.id)}" tabindex="0"><td><b>${esc(x.name)}</b> <span class="muted">${esc(x.id)}</span></td><td>${esc(x.industry)}</td><td><span class="pill">${SITE_ST[x.status] || ''}</span></td><td>${esc(x.contractStart || '-')}</td><td class="n">${x.monthlyFee ? won(x.monthlyFee) : '-'}</td><td>${done === CHECKS.length ? '<span class="pill contract">완료</span>' : `<span class="tag">${done}/${CHECKS.length}</span>`}</td><td>${esc(x.disclosureChecked || '없음')}</td></tr>`; }).join('')}
  </tbody></table></div></section>
  ${s ? siteForm(s, id === 'new') : ''}`;
}
function siteForm(s, isNew) {
  const v = k => esc(s[k] ?? '');
  const snippet = `<script src="https://(회사 사이트 주소)/t.js" data-site="${s.id || '사이트ID'}" defer></script>`;
  return `<form class="panel" id="sitef" novalidate><h2>${isNew ? '새 업체' : esc(s.name) + ' 정보'}</h2>
  <div class="form">
    <label class="f">사이트 ID (영문 소문자·숫자)<input type="text" name="id" value="${v('id')}" ${isNew ? '' : 'readonly'} pattern="[a-z0-9_-]{2,24}" required></label>
    <label class="f">브랜드<input type="text" name="name" value="${v('name')}" maxlength="40" required></label>
    <label class="f">업종<input type="text" name="industry" value="${v('industry')}" maxlength="30"></label>
    <label class="f">가맹 사이트 주소<input type="url" name="url" value="${v('url')}" maxlength="200"></label>
    <label class="f">본사 담당<input type="text" name="hqName" value="${v('hqName')}" maxlength="30"></label>
    <label class="f">본사 연락처<input type="text" name="hqPhone" value="${v('hqPhone')}" maxlength="20"></label>
    <label class="f">문의 알림 받을 본사 메일 (쉼표로 3개까지)<input type="text" name="notify" value="${v('notify')}" maxlength="200"></label>
    <label class="f">정보공개서 등록번호<input type="text" name="disclosureNo" value="${v('disclosureNo')}" maxlength="30"></label>
    <label class="f">정보공개서 확인일<input type="date" name="disclosureChecked" value="${v('disclosureChecked')}"></label>
    <label class="f">계약 시작일<input type="date" name="contractStart" value="${v('contractStart')}"></label>
    <label class="f">월 운영비 (원)<input type="number" name="monthlyFee" value="${v('monthlyFee')}" min="0" step="10000"></label>
    <label class="f">상태<select name="status">${Object.entries(SITE_ST).map(([k, t]) => `<option value="${k}" ${s.status === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
  </div>
  <fieldset style="border:0;padding:0;margin:18px 0 0"><legend><h2 style="margin:0 0 4px">법규 점검표</h2><span class="hint">한 날짜를 적으면 완료로 봅니다. 정보공개서는 공정위 가맹사업거래 사이트에서 직접 조회하세요.</span></legend>
    <div class="form" style="margin-top:10px">${CHECKS.map(([k, t]) => `<label class="f">${esc(t)}<input type="date" name="ck_${k}" value="${esc((s.checks || {})[k] || '')}"></label>`).join('')}</div></fieldset>
  <label class="f" style="margin-top:14px">메모<textarea name="memo" maxlength="1000">${v('memo')}</textarea></label>
  <p class="err" id="siteerr" role="alert"></p>
  <div class="row"><button class="btn pri" type="submit">저장</button>${isNew ? '' : `<a class="btn" href="#traffic?site=${v('id')}">유입 보기</a><a class="btn" href="#report?site=${v('id')}">리포트</a>`}</div>
  <h2 style="margin-top:22px">가맹 사이트에 붙일 코드</h2>
  <p class="hint" style="margin:-6px 0 8px">사이트의 &lt;/body&gt; 바로 앞에 붙이면 방문·전화·카톡 클릭이 기록됩니다. 문의 폼에는 data-yj-form 을 달고, 보낼 때 YJ.lead(…) 를 부릅니다.</p>
  <pre style="white-space:pre-wrap;word-break:break-all;background:var(--panel2);padding:12px;border-radius:8px;font-size:13px">${esc(snippet)}</pre>
  <button class="btn sm" type="button" data-copy="${esc(snippet)}">코드 복사</button></form>`;
}
function bindSites() {
  const f = $('#sitef'); if (!f) return;
  $$('[data-copy]').forEach(b => b.addEventListener('click', () => navigator.clipboard.writeText(b.dataset.copy).then(() => toast('복사했어요', '가맹 사이트에 붙여 넣으세요.'), () => toast('복사하지 못했어요', '코드를 직접 선택해 복사하세요.'))));
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f));
    const err = !/^[a-z0-9_-]{2,24}$/.test(d.id) || d.id === '_agency' ? '사이트 ID는 영문 소문자·숫자·-·_ 로 2~24자예요.' : !d.name.trim() ? '브랜드 이름을 적어 주세요.'
      : qs().get('id') === 'new' && sites().some(x => x.id === d.id) ? '이미 있는 사이트 ID예요.' : d.notify && d.notify.split(',').some(x => x.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.trim())) ? '알림 메일 주소 형식을 확인하세요.' : '';
    if (err) { $('#siteerr').textContent = err; return; }
    const site = { id: d.id, name: d.name.trim(), industry: d.industry, url: d.url, hqName: d.hqName, hqPhone: d.hqPhone, notify: d.notify, disclosureNo: d.disclosureNo, disclosureChecked: d.disclosureChecked, contractStart: d.contractStart, monthlyFee: +d.monthlyFee || 0, status: d.status, memo: d.memo, checks: {} };
    CHECKS.forEach(([k]) => { if (d['ck_' + k]) site.checks[k] = d['ck_' + k]; });
    try { await API.saveSite(site); toast('저장했어요', site.name); go('sites', { id: site.id }); await refresh(); }
    catch (er) { $('#siteerr').textContent = errMsg(er); }
  });
}

/* ---------- 월간 리포트 ---------- */
function vReport() {
  const q = qs(), site = q.get('site') || allIds()[0], t = today();
  const months = [...Array(6)].map((_, i) => addDays(t.slice(0, 8) + '01', -i * 28).slice(0, 7)).filter((m, i, a) => a.indexOf(m) === i);
  const m = q.get('m') || months[0], r = range(m), st = stats([site], r);
  const s = sites().find(x => x.id === site) || {};
  const src = {}; st.daily.forEach(x => Object.entries(x.src || {}).forEach(([k, v]) => { src[k] = (src[k] || 0) + v; }));
  const kw = {}; st.ads.forEach(a => { const o = kw[a.kw] || (kw[a.kw] = { kw: a.kw, clk: 0, cost: 0 }); o.clk += +a.clk || 0; o.cost += +a.cost || 0; });
  const top = Object.values(kw).map(o => ({ ...o, leads: st.list.filter(l => l.src === 'ad' && l.kw === o.kw).length })).sort((a, b) => b.cost - a.cost).slice(0, 5);
  const hrs = st.list.filter(l => l.contactedAt).map(l => (l.contactedAt - l.ts) / 36e5).sort((a, b) => a - b);
  const med = hrs.length ? hrs[Math.floor(hrs.length / 2)] : null, in24 = hrs.filter(h => h <= 24).length;
  const noteKey = `yj_note_${site}_${m}`;
  return `<div class="top no-print"><div><h1>월간 리포트</h1><p class="hint">본사에 보내는 한 장짜리 보고서예요. 개인정보는 넣지 않았어요. 인쇄 창에서 'PDF로 저장'을 고르면 파일이 됩니다.</p></div>
    <div class="row">${siteSelect('site', site, false)}<select name="m" aria-label="월">${months.map(x => `<option value="${x}" ${x === m ? 'selected' : ''}>${x.replace('-', '년 ')}월</option>`).join('')}</select><button class="btn pri" type="button" onclick="print()">인쇄 · PDF</button></div></div>
  <article class="report"><section class="panel">
    <p class="hint">${esc(s.industry || '')} 가맹 모집 · ${r.from} ~ ${r.to}${r.to === t ? ' (오늘까지)' : ''}</p>
    <h1>${esc(s.name || site)} ${+m.slice(5)}월 가맹 모집 리포트</h1>
    <div class="big">${[['광고비', wonS(st.cost)], ['순방문', fmt(st.uv) + '명'], ['문의', st.leads + '건'], ['상담', st.talk + '건'], ['계약', st.contract + '건'], ['오픈', st.open + '건']].map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('')}</div>
    <p>문의 1건당 광고비 <b>${st.adLeads ? won(st.cost / st.adLeads) : '-'}</b>, 방문 중 문의 비율 <b>${pct(st.leads, st.uv)}</b>, 본사 첫 연락까지 걸린 시간(가운데 값) <b>${med == null ? '기록 없음' : med.toFixed(1) + '시간'}</b>, 24시간 안 연락 <b>${hrs.length ? in24 + '/' + hrs.length + '건' : '-'}</b>.</p>
  </section>
  <section class="panel"><h2>하루 순방문</h2>${chart('line', r.days, perDay(st, r, 'uv'), '순방문', '명')}</section>
  <div class="grid2">
    <section class="panel"><h2>어디서 왔나</h2>${hbars(Object.keys(SRC).filter(k => src[k]).sort((a, b) => src[b] - src[a]).map(k => ({ label: SRC[k], v: src[k], note: `문의 ${st.list.filter(l => l.src === k).length}건` })))}</section>
    <section class="panel"><h2>광고비가 많이 든 키워드</h2><table><thead><tr><th>키워드</th><th class="n">클릭</th><th class="n">광고비</th><th class="n">문의</th></tr></thead><tbody>${top.map(o => `<tr><td>${esc(o.kw)}</td><td class="n">${fmt(o.clk)}</td><td class="n">${won(o.cost)}</td><td class="n">${o.leads}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">광고 기록 없음</td></tr>'}</tbody></table></section>
  </div>
  <section class="panel"><h2>다음 달 계획과 본사 확인 요청</h2><div class="note-edit" contenteditable="true" data-note="${esc(noteKey)}" aria-label="다음 달 계획 적기">${esc(LS.get(noteKey) || '예: 문의 없는 키워드 2개 중지, 블로그 글 4편, 상담 후 미팅 전환을 위해 본사 설명회 날짜 공지')}</div>
  <p class="hint">숫자는 추적 코드·네이버 광고 보고서·본사가 알려 준 상담 결과를 합친 것입니다. 계약 수는 이 달에 들어온 문의 기준이에요.</p></section></article>`;
}
function bindReport() {
  $$('.top select').forEach(sel => sel.addEventListener('change', () => setQ({ [sel.name]: sel.value })));
  const n = $('[data-note]'); if (n) n.addEventListener('input', () => LS.set(n.dataset.note, n.innerText.slice(0, 2000)));
}

/* ---------- 설정 ---------- */
function vSettings() {
  const c = API.conn(), perm = 'Notification' in window ? Notification.permission : 'unsupported';
  return `<div class="top"><div><h1>설정</h1></div></div>
  <form class="panel" id="connf"><h2>서버 연결</h2><p class="hint" style="margin:-6px 0 12px">지금: <b>${API.isLive() ? '실제 서버' : '예시 데이터'}</b>. 서버 주소와 비밀번호는 구글 앱스 스크립트 설치 후 받습니다(서버/설치방법.md).</p>
    <div class="form"><label class="f">서버 주소<input type="url" name="ep" value="${esc(c.ep || API.SERVER)}" placeholder="https://script.google.com/macros/s/…/exec"></label><label class="f">어드민 비밀번호<input type="password" name="key" autocomplete="current-password"></label></div>
    <p class="err" id="connerr" role="alert"></p>
    <div class="row"><button class="btn pri" type="submit">연결 시험하고 저장</button>${API.isLive() ? '<button class="btn" type="button" id="todemo">예시 데이터로 돌아가기</button>' : ''}</div></form>
  <section class="panel"><h2>새 문의 알림</h2><p class="hint" style="margin:-6px 0 12px">이 화면을 열어 두면 ${API.isLive() ? '30초' : '8초'}마다 새 문의를 확인해 화면 오른쪽 아래에 알려요. 화면을 닫아도 메일 알림은 서버가 보냅니다.</p>
    <div class="row"><button class="btn" type="button" id="perm" ${perm !== 'default' ? 'disabled' : ''}>${perm === 'granted' ? '브라우저 알림 켜짐' : perm === 'denied' ? '브라우저 알림이 막혀 있어요 (브라우저 설정에서 허용)' : perm === 'unsupported' ? '이 브라우저는 알림을 지원하지 않아요' : '브라우저 알림 켜기'}</button>
    <label class="row"><input type="checkbox" id="sound" ${LS.get('yj_sound') === '1' ? 'checked' : ''}> 알림 소리</label><button class="btn" type="button" id="testnoti">알림 시험</button></div></section>
  <section class="panel"><h2>개인정보</h2><p>문의 보관 기간: <b>${S.data ? S.data.retention : 365}일</b>. 지나면 서버가 매일 아침 이름·연락처·메모를 지웁니다(계약·오픈 건은 자문 후 정한 기간까지 보관). 연락처는 목록에서 가려 보이고 '번호 보기'를 눌러야 열립니다.</p></section>
  ${API.isLive() ? '' : `<section class="panel"><h2>예시 데이터</h2><p class="hint" style="margin:-6px 0 12px">가상 업체 3곳(솥담·잔뜩커피·바삭연구소)의 기록입니다. 시안 페이지에서 남긴 문의도 여기에 들어와요.</p><button class="btn" type="button" id="reseed">예시 데이터 처음부터 다시 만들기</button></section>`}`;
}
function bindSettings() {
  const f = $('#connf');
  f.addEventListener('submit', async e => {
    e.preventDefault(); const d = new FormData(f), ep = d.get('ep').trim(), key = d.get('key');
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(ep)) { $('#connerr').textContent = '서버 주소는 https://script.google.com/macros/s/…/exec 모양이어야 해요.'; return; }
    if (key.length < 12) { $('#connerr').textContent = '비밀번호는 12자 이상이에요.'; return; }
    const old = API.conn();
    API.setConn(ep, key);
    try { await API.pull(); toast('서버에 연결했어요', '이제 실제 문의가 보여요.'); LS.del && LS.del('yj_seen'); await refresh(true); go('home'); }
    catch (err) { API.setConn(old.ep, old.key); $('#connerr').textContent = errMsg(err); }
  });
  const td = $('#todemo'); if (td) td.addEventListener('click', async () => { API.setConn('', ''); await refresh(true); render(); });
  const p = $('#perm'); if (p) p.addEventListener('click', () => Notification.requestPermission().then(render));
  $('#sound').addEventListener('change', e => LS.set('yj_sound', e.target.checked ? '1' : '0'));
  $('#testnoti').addEventListener('click', () => notify({ id: 'test', site: allIds()[0] || '', name: '홍길동', src: 'ad', kw: '시험 알림' }));
  const rs = $('#reseed'); if (rs) rs.addEventListener('click', async () => { if (!confirm('예시 데이터를 지우고 새로 만들까요? 시안에서 남긴 시험 문의도 지워집니다.')) return; API.resetDemo(); LS.set('yj_seen', '[]'); await refresh(true); toast('예시 데이터를 새로 만들었어요', ''); });
}

/* ---------- 로그인 (실제 서버, 비밀번호가 없을 때) ---------- */
function vGate(msg) {
  return `<div class="gate"><form class="panel" id="gatef"><h1 style="margin-bottom:6px">어드민 로그인</h1><p class="hint" style="margin:0 0 14px">서버에 연결된 어드민이에요. 비밀번호는 이 창을 닫으면 지워집니다.</p>
  <label class="f">비밀번호<input type="password" name="key" autocomplete="current-password" required></label><p class="err" role="alert">${esc(msg || '')}</p>
  <div class="row"><button class="btn pri">들어가기</button><button class="btn" type="button" id="gdemo">예시 데이터로 보기</button></div></form></div>`;
}
function bindGate() {
  const f = $('#gatef');
  f.addEventListener('submit', async e => { e.preventDefault(); API.setConn(API.conn().ep, new FormData(f).get('key')); await refresh(true); });
  $('#gdemo').addEventListener('click', async () => { API.setConn('', ''); await refresh(true); });
}

/* ---------- 새 문의 알림 ---------- */
function toast(title, body, href) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.innerHTML = `<div><b>${esc(title)}</b><span>${esc(body)}</span></div>${href ? `<a class="btn sm" href="${esc(href)}">보기</a>` : ''}`;
  $('#toasts').append(t);
  setTimeout(() => t.remove(), href ? 12000 : 4000);
}
function beep() {
  if (LS.get('yj_sound') !== '1') return;
  try { const a = new AudioContext(), o = a.createOscillator(), g = a.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(0.12, a.currentTime); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.35); o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + 0.35); } catch (_) { /* 소리 못 내도 알림은 뜬다 */ }
}
function notify(l) {
  const title = `새 ${l.site === '_agency' ? '광고 수주' : '가맹'} 문의 · ${siteName(l.site)}`;
  const body = `${maskName(l.name)} · ${SRC[l.src] || ''}${l.kw ? ` '${l.kw}'` : ''}`;
  toast(title, body, l.site === '_agency' ? `#agency?id=${l.id}` : `#leads?id=${l.id}`);
  beep();
  if ('Notification' in window && Notification.permission === 'granted' && document.hidden) { try { new Notification(title, { body, tag: l.id }); } catch (_) { /* 모바일 일부는 막힘 */ } }
}
function checkNew(first) {
  let seen;
  try { seen = new Set(JSON.parse(LS.get('yj_seen') || 'null') || []); } catch (_) { seen = new Set(); }
  const ids = S.data.leads.map(l => l.id);
  if (first && !seen.size) { LS.set('yj_seen', JSON.stringify(ids.slice(0, 3000))); return; }
  const fresh = S.data.leads.filter(l => !seen.has(l.id));
  fresh.slice(0, 3).forEach(notify);
  if (fresh.length > 3) toast(`새 문의 ${fresh.length - 3}건 더`, '문의함에서 확인하세요.', '#leads?status=new');
  if (fresh.length) LS.set('yj_seen', JSON.stringify([...fresh.map(l => l.id), ...seen].slice(0, 3000)));
}

/* ---------- 틀·이동 ---------- */
const ERR = { auth: '비밀번호가 맞지 않아요.', locked: '비밀번호를 10번 틀려 10분 동안 잠겼어요.', network: '서버에 닿지 않아요. 주소와 인터넷 연결을 확인하세요.', id: '사이트 ID를 확인하세요.', server: '서버에서 오류가 났어요. 잠시 후 다시 해 보세요.', none: '문의를 찾지 못했어요. 새로고침해 보세요.' };
const errMsg = e => ERR[e && e.message] || '처리하지 못했어요 (' + esc(e && e.message) + ')';
const ROUTES = { home: ['현황', vHome], leads: ['문의함', () => vLeads(false)], traffic: ['유입', vTraffic], exposure: ['노출', vExposure], sites: ['업체', vSites], report: ['월간 리포트', vReport], agency: ['광고 수주 문의', () => vLeads(true)], settings: ['설정', vSettings] };
const BIND = { leads: () => bindLeads(false), agency: () => bindLeads(true), exposure: bindExposure, sites: bindSites, report: bindReport, settings: bindSettings };

function render() {
  const main = $('#main');
  $('#demo').hidden = API.isLive();
  $('#mode').innerHTML = API.needsKey() ? '<b>로그인 필요</b>비밀번호를 넣으면 실제 문의가 보여요' : API.isLive() ? '<b>실제 서버 연결됨</b>새 문의를 30초마다 확인해요' : '<b>예시 데이터</b>가상 업체 3곳 기록이에요';
  if (API.needsKey() || !S.data) { $('#nav').innerHTML = ''; main.innerHTML = vGate(S.err ? errMsg({ message: S.err }) : ''); bindGate(); return; }
  const route = (location.hash.slice(1).split('?')[0] || 'home');
  const [title, view] = ROUTES[route] || ROUTES.home;
  const cnt = { leads: S.data.leads.filter(l => l.site !== '_agency' && l.status === 'new').length, agency: S.data.leads.filter(l => l.site === '_agency' && l.status === 'new').length };
  $('#nav').innerHTML = Object.entries(ROUTES).map(([k, [t]]) => `<a href="#${k}" ${k === (ROUTES[route] ? route : 'home') ? 'aria-current="page"' : ''}>${t}${cnt[k] ? `<span class="cnt" aria-label="새 문의 ${cnt[k]}건">${cnt[k]}</span>` : ''}</a>`).join('');
  pending.length = 0;
  main.innerHTML = view();
  pending.forEach(f => f());
  document.title = `${cnt.leads + cnt.agency ? `(${cnt.leads + cnt.agency}) ` : ''}${title} · 브랜드리움 어드민`;
  $$('[data-period]').forEach(b => b.addEventListener('click', () => setQ({ p: b.dataset.period })));
  $$('.top select[name=site]').forEach(sel => sel.addEventListener('change', () => setQ({ site: sel.value })));
  $$('tr[data-href]').forEach(tr => { const open = () => { location.hash = tr.dataset.href; }; tr.addEventListener('click', open); tr.addEventListener('keydown', e => { if (e.key === 'Enter') open(); }); });
  (BIND[route] || (() => {}))();
}

async function refresh(first) {
  if (API.needsKey()) { S.data = null; render(); return; } // 빈 비밀번호로 서버에 물으면 틀린 횟수가 쌓여 대표도 10분 잠긴다
  try { S.data = await API.pull(); S.err = ''; checkNew(first); }
  catch (e) { S.err = e.message; if (e.message === 'auth') API.setConn(API.conn().ep, ''); if (!S.data || e.message === 'auth') S.data = null; }
  const typing = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || (document.activeElement && document.activeElement.isContentEditable);
  if (first || (!typing && location.hash.slice(1).split('?')[0] !== 'settings')) render(); // 설정 화면은 입력 중이던 서버 주소가 지워지지 않게 다시 그리지 않는다
}

let lastRoute = '';
window.addEventListener('hashchange', () => {
  const r = location.hash.slice(1).split('?')[0];
  render();
  if (r !== lastRoute) { lastRoute = r; $('#main').focus({ preventScroll: true }); window.scrollTo(0, 0); }
});
let rt;
window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { const a = document.activeElement; if (!(a && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) render(); }, 200); });
setInterval(() => { if (!document.hidden && !API.needsKey()) refresh(); }, API.isLive() ? 30000 : 8000);
lastRoute = location.hash.slice(1).split('?')[0];
refresh(true);
})();
