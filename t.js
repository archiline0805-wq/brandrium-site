/* 가맹모집 사이트 추적 코드 — 각 사이트 </body> 앞에 한 줄로 붙인다.
   <script src="https://회사주소/t.js" data-site="sotdam" defer></script>
   기록: 방문(view) · 폼 입력 시작(start) · 전화 클릭(call) · 카톡 클릭(kakao) · 문의(lead)
   서버 주소(EP)가 비어 있으면 예시 모드: 같은 브라우저의 localStorage에만 쌓이고 어드민 예시 화면이 읽는다. */
(() => {
  const EP = 'https://script.google.com/macros/s/AKfycbwMH25zxMPfCee-ihvxvfSJadl7ax9w0LQVM45x92gpTD-hn07Op95IHHl4w7Oa7Vh88Q/exec'; // 구글 앱스 스크립트 배포 주소. 서버 연결 때 여기 한 곳만 바꾼다.
  const me = document.currentScript;
  const SITE = (me && me.dataset.site || '').slice(0, 24);
  const ENDPOINT = (me && me.dataset.endpoint) || EP;
  const INBOX = 'yj_demo_inbox';
  if (!/^[a-z0-9_-]{2,24}$/.test(SITE)) return console.warn('[t.js] data-site 가 없습니다');

  const ss = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (_) { return null; } };
  const rnd = () => Math.random().toString(36).slice(2, 12);

  // 유입 경로: 처음 들어온 순간 한 번만 정하고 이번 방문 동안 유지한다
  const classify = (ref, q) => {
    const kw = (q.get('n_keyword') || q.get('n_query') || q.get('utm_term') || '').slice(0, 60);
    const camp = (q.get('utm_campaign') || '').slice(0, 60);
    const um = (q.get('utm_medium') || '').toLowerCase();
    let host = '';
    try { host = ref ? new URL(ref).hostname : ''; } catch (_) { /* 잘못된 referrer는 직접 유입으로 */ }
    let src = 'etc';
    if (q.has('n_media') || q.has('n_keyword') || q.has('n_query') || /^(cpc|ad|sa|powerlink)$/.test(um)) src = 'ad';
    else if (um === 'blog' || /(^|\.)blog\.naver\.com$|tistory\.com$|brunch\.co\.kr$|(^|\.)post\.naver\.com$/.test(host)) src = 'blog';
    else if (/(^|\.)search\.naver\.com$|(^|\.)google\.|search\.daum\.net$|bing\.com$|search\.zum\.com$/.test(host)) src = 'search';
    else if (/instagram\.com$|facebook\.com$|kakao\.com$|youtube\.com$|(^|\.)t\.co$|threads\.net$/.test(host) || um === 'sns') src = 'sns';
    else if (!host || host === location.hostname) src = 'direct';
    return { src, kw, camp };
  };
  let att = null;
  try { att = JSON.parse(ss('yj_att') || 'null'); } catch (_) { att = null; }
  if (!att) { att = classify(document.referrer, new URLSearchParams(location.search)); ss('yj_att', JSON.stringify(att)); }
  let sid = ss('yj_sid');
  if (!sid) { sid = rnd(); ss('yj_sid', sid); }
  const dev = matchMedia('(max-width: 767px)').matches ? 'm' : 'd';

  const demoPush = item => {
    try {
      const box = JSON.parse(localStorage.getItem(INBOX) || '[]');
      box.push(item);
      localStorage.setItem(INBOX, JSON.stringify(box.slice(-2000)));
    } catch (_) { /* 저장 공간이 없으면 예시 기록은 버린다 */ }
  };
  const base = () => ({ s: SITE, src: att.src, kw: att.kw, camp: att.camp, dev, sid, ts: Date.now() });

  const send = t => {
    const p = { a: 'ev', t, path: location.pathname.slice(0, 80), ...base() };
    if (!ENDPOINT) return demoPush(p);
    const body = JSON.stringify(p);
    if (!(navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, body))) fetch(ENDPOINT, { method: 'POST', body, keepalive: true }).catch(() => {});
  };

  send('view');
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a');
    if (!a) return;
    const h = a.getAttribute('href') || '';
    if (h.startsWith('tel:')) send('call');
    else if (a.dataset.yj === 'kakao' || /pf\.kakao\.com|open\.kakao\.com/.test(h)) send('kakao');
  }, true);
  let started = false;
  document.addEventListener('focusin', e => {
    if (!started && e.target.closest && e.target.closest('form[data-yj-form]')) { started = true; send('start'); }
  });

  const okPhone = v => /^0\d{8,10}$/.test(String(v || '').replace(/\D/g, ''));
  const clip = (v, n) => String(v == null ? '' : v).trim().slice(0, n);

  // 문의 보내기: 화면의 폼이 검사를 마친 뒤 부른다. 서버도 같은 검사를 다시 한다.
  // fields: { name, phone, region, hp(숨은 칸), ...선택 항목 }  consent: 동의문 버전 문자열
  window.YJ = {
    site: SITE,
    lead(fields, consent) {
      const f = fields || {};
      if (!clip(f.name, 30) || !okPhone(f.phone) || !consent) return Promise.resolve({ ok: false, error: 'invalid' });
      const extra = {};
      Object.keys(f).filter(k => !['name', 'phone', 'region', 'hp'].includes(k)).slice(0, 12)
        .forEach(k => { extra[clip(k, 20)] = clip(f[k], 500); });
      const p = { a: 'lead', name: clip(f.name, 30), phone: String(f.phone).replace(/\D/g, ''), region: clip(f.region, 30),
        extra, consent: clip(consent, 40), hp: clip(f.hp, 50), ...base() };
      if (!ENDPOINT) { demoPush(p); return Promise.resolve({ ok: true, demo: true }); }
      return fetch(ENDPOINT, { method: 'POST', body: JSON.stringify(p) })
        .then(r => r.json()).catch(() => ({ ok: false, error: 'network' }));
    }
  };
})();
