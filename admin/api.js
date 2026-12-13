/* 어드민 데이터 연결.
   - 실제 모드(기본): 아래 SERVER(구글 앱스 스크립트)에서 읽고 쓴다. 아이디·비밀번호로 로그인하기 전엔 로그인 화면만 보인다.
     로그인 표(토큰)와 내 정보는 sessionStorage 에만 둔다(창을 닫으면 지워짐).
   - 예시 모드: 로그인 화면의 '예시 데이터로 보기'를 누르면(이 창을 닫을 때까지) 브라우저 안에 가상 업체 7곳의 예시 데이터를 만들어 쓴다.
     같은 브라우저에서 t.js 가 붙은 페이지(시안 등)에 남긴 방문·문의는 'yj_demo_inbox' 로 들어와 합쳐진다. */
const API = (() => {
  const mem = {};
  const LS = {
    get: k => { try { return localStorage.getItem(k); } catch (_) { return mem[k] ?? null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) { mem[k] = v; } },
    del: k => { try { localStorage.removeItem(k); } catch (_) { delete mem[k]; } }
  };
  const SS = {
    get: k => { try { return sessionStorage.getItem(k); } catch (_) { return mem['s:' + k] ?? null; } },
    set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (_) { mem['s:' + k] = v; } }
  };
  const DB = 'yj_demo_db_v3', INBOX = 'yj_demo_inbox';
  const EV_TYPES = ['view', 'start', 'call', 'kakao'];
  const SRCS = ['ad', 'blog', 'search', 'sns', 'direct', 'etc'];

  const kday = ts => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ts));

  // 서버(Code.gs aggregate_)와 같은 규칙. 고치면 둘 다 고친다 — 서버/test.mjs 가 둘이 같은지 확인한다
  function aggregate(ev) {
    const m = {};
    ev.forEach(e => {
      const d = kday(e.ts), k = d + '|' + e.site;
      const o = m[k] || (m[k] = { d, s: e.site, view: 0, uv: 0, start: 0, call: 0, kakao: 0, src: {}, dev: { m: 0, d: 0 }, u: {} });
      if (EV_TYPES.indexOf(e.t) < 0) return;
      o[e.t]++;
      if (e.t === 'view') {
        o.src[e.src] = (o.src[e.src] || 0) + 1;
        o.dev[e.dev === 'm' ? 'm' : 'd']++;
        if (!o.u[e.sid]) { o.u[e.sid] = 1; o.uv++; }
      }
    });
    return Object.keys(m).sort().map(k => { const o = m[k]; delete o.u; return o; });
  }

  /* ---------- 실제 모드 ---------- */
  const SERVER = 'https://script.google.com/macros/s/AKfycbwMH25zxMPfCee-ihvxvfSJadl7ax9w0LQVM45x92gpTD-hn07Op95IHHl4w7Oa7Vh88Q/exec'; // 회사 사이트 t.js 의 EP와 같은 값(build-company.sh가 검사)
  const conn = () => ({ ep: SS.get('yj_demo') === '1' ? '' : LS.get('yj_ep') || SERVER, tok: SS.get('yj_tok') || '' });
  const setSession = (tok, me) => { SS.set('yj_tok', tok); SS.set('yj_me', me ? JSON.stringify(me) : ''); };
  const myInfo = () => { try { return JSON.parse(SS.get('yj_me') || 'null'); } catch (_) { return null; } };
  async function call(op, rest) {
    const { ep, tok } = conn();
    let j;
    try {
      const r = await fetch(ep, { method: 'POST', body: JSON.stringify({ a: 'admin', tok, op, ...rest }) });
      j = await r.json();
    } catch (_) { throw new Error('network'); }
    if (!j.ok) { if (j.error === 'auth' || j.error === 'temp') setSession('', null); throw new Error(j.error || 'server'); } // 로그인이 풀렸으면 로그인 화면으로
    return j;
  }

  /* ---------- 예시 모드 ---------- */
  function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  function seed() {
    const R = rng(20261211);
    const pick = (arr, w) => { let x = R() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < arr.length; i++) { x -= w[i]; if (x < 0) return arr[i]; } return arr[arr.length - 1]; };
    const pois = l => { let k = 0, p = 1; const L = Math.exp(-l); do { k++; p *= R(); } while (p > L); return k - 1; };
    const now = Date.now(), D = 864e5;
    const sites = [
      { id: 'sotdam', name: '솥담', industry: '한식 솥밥', url: '../work/sotdam/index.html', hqName: '김*호 실장', hqPhone: '02-000-0000', notify: 'hq-sotdam@example.com', disclosureNo: '2025-0000000', disclosureChecked: kday(now - 20 * D), contractStart: kday(now - 75 * D), monthlyFee: 900000, status: 'active', memo: '예시 업체',
        checks: { disclosure: kday(now - 20 * D), direct1y: kday(now - 75 * D), consign: kday(now - 74 * D), privacy: kday(now - 74 * D), copyOk: kday(now - 70 * D) }, start: 75, base: 95, kws: ['솥밥 창업', '한식 프랜차이즈', '소자본 창업', '1인 창업', '10평 창업'] },
      { id: 'janttuk', name: '잔뜩커피', industry: '저가 커피', url: '../work/janttuk/index.html', hqName: '이*진 대표', hqPhone: '031-000-0000', notify: '', disclosureNo: '2024-0000000', disclosureChecked: kday(now - 120 * D), contractStart: kday(now - 50 * D), monthlyFee: 700000, status: 'active', memo: '예시 업체',
        checks: { disclosure: kday(now - 120 * D), direct1y: kday(now - 50 * D), consign: kday(now - 49 * D), privacy: '', copyOk: kday(now - 45 * D) }, start: 50, base: 70, kws: ['저가 커피 창업', '카페 창업 비용', '소형 카페 프랜차이즈', '테이크아웃 창업'] },
      { id: 'goyo', name: '고요서재', industry: '무인 스터디카페', url: '../work/goyo/index.html', hqName: '박*연 이사', hqPhone: '02-000-0000', notify: 'hq-goyo@example.com', disclosureNo: '2025-0000000', disclosureChecked: kday(now - 35 * D), contractStart: kday(now - 60 * D), monthlyFee: 0, status: 'active', memo: '예시 업체',
        checks: { disclosure: kday(now - 35 * D), direct1y: kday(now - 60 * D), consign: kday(now - 59 * D), privacy: kday(now - 59 * D), copyOk: kday(now - 55 * D) }, start: 60, base: 60, kws: ['스터디카페 창업', '무인 창업', '스터디카페 창업 비용', '부업 창업'] },
      { id: 'danjeong', name: '단정헤어', industry: '미용실', url: '../work/danjeong/index.html', hqName: '이*아 원장', hqPhone: '032-000-0000', notify: 'hq-danjeong@example.com', disclosureNo: '2025-0000000', disclosureChecked: kday(now - 40 * D), contractStart: kday(now - 40 * D), monthlyFee: 0, status: 'active', memo: '예시 업체',
        checks: { disclosure: kday(now - 40 * D), direct1y: kday(now - 40 * D), consign: kday(now - 39 * D), privacy: kday(now - 39 * D), copyOk: '' }, start: 40, base: 45, kws: ['미용실 창업', '미용실 프랜차이즈', '헤어샵 창업 비용'] },
      { id: 'yunseul', name: '윤슬디테일링', industry: '디테일링 세차', url: '../work/yunseul/index.html', hqName: '최*민 팀장', hqPhone: '031-000-0000', notify: '', disclosureNo: '2024-0000000', disclosureChecked: kday(now - 90 * D), contractStart: kday(now - 30 * D), monthlyFee: 0, status: 'active', memo: '예시 업체',
        checks: { disclosure: kday(now - 90 * D), direct1y: kday(now - 30 * D), consign: kday(now - 29 * D), privacy: '', copyOk: kday(now - 26 * D) }, start: 30, base: 30, kws: ['디테일링 창업', '세차장 창업', '광택 창업', '유리막 코팅 창업'] },
      { id: 'deungjan', name: '등잔', industry: '꼬치구이 주점', url: '../work/deungjan/index.html', hqName: '정*호 대표', hqPhone: '02-000-0000', notify: 'hq-deungjan@example.com', disclosureNo: '', disclosureChecked: '', contractStart: kday(now - 12 * D), monthlyFee: 0, status: 'pilot', memo: '예시 업체 · 파일럿',
        checks: { disclosure: '', direct1y: kday(now - 12 * D), consign: kday(now - 11 * D), privacy: '', copyOk: '' }, start: 12, base: 40, kws: ['주점 창업', '이자카야 창업', '꼬치집 창업', '술집 프랜차이즈'] },
      { id: 'basak', name: '바삭연구소', industry: '치킨', url: 'https://example.com/basak', hqName: '박*수 팀장', hqPhone: '051-000-0000', notify: '', disclosureNo: '', disclosureChecked: '', contractStart: kday(now - 20 * D), monthlyFee: 500000, status: 'pilot', memo: '예시 업체 · 파일럿',
        checks: { disclosure: '', direct1y: '', consign: kday(now - 19 * D), privacy: '', copyOk: '' }, start: 20, base: 35, kws: ['치킨 창업', '배달 치킨 프랜차이즈', '소자본 치킨집'] }
    ];
    const daily = [], leads = [], ads = [], ranks = [];
    const NAMES = '김민준 이서연 박지훈 최유진 정현우 강수빈 조은지 윤태호 장미경 임도윤 한지민 오세훈 서하늘 신동욱 권나래 황보람'.split(' ');
    const REG = ['서울', '경기', '인천', '부산', '대구', '대전', '광주', '충남', '경남'];
    const EXTRA = [['예산', ['7천만원 이하', '7천만~1억원', '1억원 이상', '']], ['점포', ['있음', '없음', '알아보는 중', '']], ['오픈 시기', ['3개월 안', '6개월 안', '아직 모름', '']]];
    let n = 0;
    sites.forEach(s => {
      for (let i = s.start; i >= 0; i--) {
        const t0 = now - i * D, d = kday(t0);
        const wd = new Date(t0).getDay();
        const grow = 1 + (s.start - i) / s.start * 0.35;
        const uv = Math.max(0, Math.round(s.base * grow * (wd === 0 || wd === 6 ? 0.72 : 1) * (0.8 + R() * 0.4) * (i === 0 ? 0.45 : 1)));
        const view = Math.round(uv * (1.15 + R() * 0.2));
        const src = {};
        for (let k = 0; k < view; k++) { const x = pick(SRCS, [46, 19, 18, 6, 9, 2]); src[x] = (src[x] || 0) + 1; }
        const m = Math.round(view * (0.7 + R() * 0.1));
        daily.push({ d, s: s.id, view, uv, start: Math.round(uv * (0.07 + R() * 0.03)), call: pois(uv * 0.015), kakao: pois(uv * 0.012), src, dev: { m, d: view - m } });
        // 문의: 순방문의 약 3%
        const nl = pois(uv * 0.031);
        for (let k = 0; k < nl; k++) {
          const ts = t0 - Math.floor(R() * (i === 0 ? 6 : 20)) * 36e5;
          const age = (now - ts) / D;
          const st = age < 0.6 ? pick(['new', 'sent'], [6, 4]) : age < 2 ? pick(['sent', 'contacted'], [3, 7]) : age < 10 ? pick(['contacted', 'meeting', 'hold', 'invalid'], [55, 20, 13, 12]) : pick(['contacted', 'meeting', 'contract', 'open', 'hold', 'invalid'], [38, 18, 8, 4, 18, 14]);
          const src2 = pick(SRCS, [55, 15, 17, 4, 7, 2]);
          const contacted = st === 'new' || (st === 'sent' && R() < 0.6) ? '' : ts + (1 + R() * 30) * 36e5;
          const extra = {};
          EXTRA.forEach(([k2, v]) => { const x = v[Math.floor(R() * v.length)]; if (x) extra[k2] = x; });
          n++;
          leads.push({ id: d.slice(2).replace(/-/g, '') + '-' + (100000 + n).toString(16).slice(-6), ts, site: s.id, name: NAMES[Math.floor(R() * NAMES.length)], phone: '0100000' + String(1000 + Math.floor(R() * 9000)),
            region: REG[Math.floor(R() * REG.length)], extra, src: src2, kw: src2 === 'ad' ? s.kws[Math.floor(R() * s.kws.length)] : '', camp: '', dev: R() < 0.75 ? 'm' : 'd', consent: 'privacy-2026-12',
            status: st, statusAt: ts + 36e5, contactedAt: contacted && contacted < now ? contacted : '', memo: '', dup: R() < 0.04 });
        }
        // 광고 성과: 키워드별
        if (i > 0) s.kws.forEach((kw, j) => {
          const imp = Math.round((s.base * 9 / (j + 1)) * (0.7 + R() * 0.6));
          const clk = Math.round(imp * (0.012 + R() * 0.02) * (j === s.kws.length - 1 ? 0.5 : 1));
          ads.push({ d, site: s.id, kw, imp, clk, cost: clk * Math.round(900 + R() * 2600 + (j === 0 ? 1500 : 0)), rank: Math.round((1.5 + j * 0.6 + R()) * 10) / 10 });
        });
        if (i % 7 === 0) s.kws.slice(0, 3).forEach((kw, j) => {
          ranks.push({ d, site: s.id, kw, where: 'blog', rank: Math.max(1, Math.round(4 + j * 3 + (i / 7) * 0.8 + (R() - 0.5) * 3)) });
          if (j === 0) ranks.push({ d, site: s.id, kw, where: 'place', rank: Math.max(1, Math.round(9 + (i / 7) * 1.2 + (R() - 0.5) * 2)) });
        });
      }
    });
    // 회사 사이트로 들어온 광고 수주 문의
    [[0.2, '정*우', '한그릇국수', '1~5곳', '등록됨', '월 100만~300만원', '모집 페이지, 네이버 광고', 'new'],
     [1.4, '문*희', '오늘도떡볶이', '6~20곳', '등록됨', '월 300만원 이상', '모집 페이지, 네이버 광고, 오픈 마케팅', 'contacted'],
     [6, '배*철', '골목포차', '0곳(직영만)', '준비 중', '아직 모름', '모집 페이지', 'hold'],
     [12, '유*아', '달빛베이글', '1~5곳', '등록됨', '월 100만원 이하', '네이버 광고', 'meeting']]
      .forEach(([ago, name, brand, stores, disc, budget, svc, st], i) => leads.push({ id: kday(now - ago * D).slice(2).replace(/-/g, '') + '-a' + i, ts: now - ago * D, site: '_agency', name, phone: '0100000' + (2100 + i * 37),
        region: '', extra: { 브랜드: brand, '가맹점 수': stores, 정보공개서: disc, '월 광고 예산': budget, '원하는 서비스': svc }, src: i % 2 ? 'search' : 'ad', kw: i % 2 ? '' : '가맹 모집 마케팅', camp: '', dev: 'd',
        consent: 'agency-2026-12', status: st, statusAt: now - ago * D, contactedAt: st === 'new' ? '' : now - ago * D + 3 * 36e5, memo: '', dup: false }));
    sites.forEach(s => { delete s.start; delete s.base; delete s.kws; });
    leads.sort((a, b) => b.ts - a.ts);
    return { v: 1, sites, leads, daily, ads, ranks, retention: 365 };
  }

  const load = () => { try { const db = JSON.parse(LS.get(DB) || 'null'); if (db && db.v === 1) return db; } catch (_) { /* 깨졌으면 새로 만든다 */ } const db = seed(); LS.set(DB, JSON.stringify(db)); return db; };
  const save = db => LS.set(DB, JSON.stringify(db));

  // t.js 가 같은 브라우저에 쌓아 둔 기록을 예시 데이터에 합친다
  function absorb(db) {
    let box = [];
    try { box = JSON.parse(LS.get(INBOX) || '[]'); } catch (_) { box = []; }
    if (!box.length) return;
    LS.del(INBOX);
    const ids = db.sites.map(s => s.id);
    const ev = box.filter(p => p.a === 'ev' && ids.includes(p.s) && EV_TYPES.includes(p.t))
      .map(p => ({ ts: p.ts, site: p.s, t: p.t, src: SRCS.includes(p.src) ? p.src : 'etc', dev: p.dev, sid: p.sid }));
    aggregate(ev).forEach(a => {
      const o = db.daily.find(x => x.d === a.d && x.s === a.s);
      if (!o) return db.daily.push(a);
      ['view', 'uv', 'start', 'call', 'kakao'].forEach(k => { o[k] += a[k]; });
      Object.keys(a.src).forEach(k => { o.src[k] = (o.src[k] || 0) + a.src[k]; });
      o.dev.m += a.dev.m; o.dev.d += a.dev.d;
    });
    box.filter(p => p.a === 'lead' && (p.s === '_agency' || ids.includes(p.s)) && !p.hp && /^0\d{8,10}$/.test(p.phone || '')).forEach(p => {
      const dup = db.leads.some(l => l.site === p.s && l.phone === p.phone && p.ts - l.ts < 30 * 864e5);
      db.leads.unshift({ id: kday(p.ts).slice(2).replace(/-/g, '') + '-' + Math.random().toString(16).slice(2, 8), ts: p.ts, site: p.s, name: String(p.name).slice(0, 30), phone: p.phone, region: String(p.region || '').slice(0, 30),
        extra: p.extra || {}, src: SRCS.includes(p.src) ? p.src : 'etc', kw: p.kw || '', camp: p.camp || '', dev: p.dev, consent: p.consent, status: 'new', statusAt: p.ts, contactedAt: '', memo: '', dup });
    });
    db.leads.sort((a, b) => b.ts - a.ts);
    save(db);
  }

  const demo = {
    async pull() { const db = load(); absorb(db); return { now: Date.now(), retention: db.retention, sites: db.sites, leads: db.leads, daily: db.daily, ads: db.ads, ranks: db.ranks }; },
    async setLead(id, patch) {
      const db = load(), l = db.leads.find(x => x.id === id);
      if (!l) throw new Error('none');
      if (patch.status !== undefined) { l.status = patch.status; l.statusAt = Date.now(); }
      if (patch.memo !== undefined) l.memo = String(patch.memo).slice(0, 1000);
      if (patch.contacted !== undefined) l.contactedAt = patch.contacted ? Date.now() : '';
      save(db);
    },
    async saveSite(s) {
      if (!/^[a-z0-9_-]{2,24}$/.test(s.id || '') || s.id === '_agency') throw new Error('id');
      const db = load(), i = db.sites.findIndex(x => x.id === s.id);
      if (i >= 0) db.sites[i] = s; else db.sites.push(s);
      save(db);
    },
    async importAds(rows) {
      const db = load(), ids = db.sites.map(s => s.id), map = {};
      db.ads.forEach(a => { map[a.d + '|' + a.site + '|' + a.kw] = a; });
      const ok = rows.filter(r => /^\d{4}-\d{2}-\d{2}$/.test(r.d) && ids.includes(r.s) && r.kw);
      ok.forEach(r => { map[r.d + '|' + r.s + '|' + r.kw] = { d: r.d, site: r.s, kw: r.kw, imp: r.imp, clk: r.clk, cost: r.cost, rank: r.rank }; });
      db.ads = Object.values(map);
      save(db);
      return { added: ok.length, skipped: rows.length - ok.length };
    },
    async addRank(r) { const db = load(); db.ranks.push({ d: r.d, site: r.s, kw: r.kw, where: r.where, rank: r.rank }); save(db); },
    async setUser() { throw new Error('demo'); },
    async resetPw() { throw new Error('demo'); }
  };

  const live = {
    async pull() { const j = await call('pull'); SS.set('yj_me', JSON.stringify(j.me)); return j.data; },
    async setLead(id, patch) { await call('setLead', { id, patch }); },
    async saveSite(site) { await call('saveSite', { site }); },
    async importAds(rows) { return call('importAds', { rows }); },
    async addRank(r) { await call('addRank', { r }); },
    async setUser(user) { await call('setUser', { user }); },
    async resetPw(id) { return (await call('resetPw', { id })).temp; }
  };

  const isLive = () => !!conn().ep;
  const impl = () => (isLive() ? live : demo);
  return {
    isLive, needsLogin: () => isLive() && !conn().tok, conn, SERVER,
    me: () => (isLive() ? myInfo() : { id: 'demo', name: '예시', role: 'owner', sites: [] }),
    setDemo(on) { SS.set('yj_demo', on ? '1' : ''); },
    async login(uid, pw) { const j = await call('login', { uid, pw }); setSession(j.tok, j.me); return j.me; },
    signup: f => call('signup', f),
    bootstrap: f => call('bootstrap', f),
    async changePw(old, pw) { await call('changePw', { old, pw }); const m = myInfo(); if (m) { m.temp = false; SS.set('yj_me', JSON.stringify(m)); } },
    async logout() { try { await call('logout'); } catch (_) { /* 이미 풀렸어도 이 창에서는 지운다 */ } setSession('', null); },
    setUser: u => impl().setUser(u), resetPw: id => impl().resetPw(id),
    resetDemo() { LS.del(DB); LS.del(INBOX); },
    pull: () => impl().pull(), setLead: (i, p) => impl().setLead(i, p), saveSite: s => impl().saveSite(s),
    importAds: r => impl().importAds(r), addRank: r => impl().addRank(r),
    LS, kday, _aggregate: aggregate, _seed: seed
  };
})();
if (typeof module !== 'undefined') module.exports = API;
