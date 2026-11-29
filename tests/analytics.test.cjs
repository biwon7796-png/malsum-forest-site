const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

const SOURCE = fs.readFileSync(path.join(__dirname, '..', 'js', 'analytics.js'), 'utf8');

function harness({ href = 'https://www.malsumforest.com/', title = '말씀의 숲', nav = {}, storage = {}, existingGtag = false } = {}) {
  const listeners = { window: {}, document: {} };
  const timers = [];
  const appended = [];
  const store = new Map(Object.entries(storage));
  let url = new URL(href);
  const location = {
    get href() { return url.href; }, get protocol() { return url.protocol; }, get host() { return url.host; },
    get hostname() { return url.hostname; }, get pathname() { return url.pathname; },
    get search() { return url.search; }, get hash() { return url.hash; }
  };
  const on = bucket => (type, fn) => { (listeners[bucket][type] ||= []).push(fn); };
  const document = {
    title, referrer: '',
    head: { appendChild: el => appended.push(el) },
    documentElement: {},
    createElement: () => ({}),
    querySelector: sel => (sel.includes('googletagmanager') && existingGtag ? {} : null),
    addEventListener: on('document')
  };
  const window = {
    location, document,
    navigator: { ...nav },
    localStorage: { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) },
    matchMedia: () => ({ matches: false }),
    history: { pushState(_s, _t, next) { url = new URL(next, url); }, replaceState(_s, _t, next) { url = new URL(next, url); } },
    addEventListener: on('window'),
    console: { info() {}, warn() {} }
  };
  const context = {
    window, document, URL, Date, String, Object,
    console: window.console,
    setTimeout: fn => { timers.push(fn); return timers.length; },
    clearTimeout: id => { timers[id - 1] = null; }
  };
  const run = () => vm.runInNewContext(SOURCE, context);
  const flush = () => { while (timers.length) { const fn = timers.shift(); if (fn) fn(); } };
  const fire = (bucket, type, event = {}) => (listeners[bucket][type] || []).forEach(fn => fn(event));
  const go = next => { url = new URL(next, url); };
  return { window, document, run, flush, fire, go, appended, store, setTitle: t => { document.title = t; } };
}

function link(href, text = '링크', containerTitle) {
  const heading = containerTitle ? { textContent: containerTitle } : null;
  const box = containerTitle ? { getAttribute: () => null, querySelector: () => heading } : null;
  const a = {
    href, textContent: text,
    getAttribute: () => null,
    closest(sel) {
      if (sel === 'a[href]') return a;
      if (sel === '[data-book-title]') return null;
      return box;
    }
  };
  return { target: { closest: sel => a.closest(sel) }, type: 'click', button: 0 };
}

const events = h => [...h.window.__malsumAnalytics.log].map(([name]) => name);

test('운영 도메인에서 gtag.js를 한 번 불러오고, 첫 page_view는 태그 자동 전송에 맡긴다', () => {
  const h = harness();
  h.run();
  h.flush();
  assert.equal(h.appended.length, 1);
  assert.match(h.appended[0].src, /googletagmanager\.com\/gtag\/js\?id=G-DQVZNY3GMH$/);
  const config = [...h.window.dataLayer].find(args => args[0] === 'config');
  assert.equal(config[1], 'G-DQVZNY3GMH');
  assert.equal('send_page_view' in config[2], false);
  const set = [...h.window.dataLayer].find(args => args[0] === 'set');
  assert.equal(set[1].content_group, '홈');
  // 첫 화면 page_view를 직접 보내지 않는다(태그 자동 전송과 중복 방지).
  assert.equal([...h.window.dataLayer].some(args => args[0] === 'event'), false);
  assert.equal(config[2].allow_google_signals, false);
  assert.equal('debug_mode' in config[2], false);
  assert.deepEqual(events(h), ['page_view']);
  const pv = h.window.__malsumAnalytics.log[0][1];
  assert.equal(pv.page_location, 'https://www.malsumforest.com/');
  assert.equal(pv.content_group, '홈');
  assert.equal(pv.automatic, true);
});

test('스크립트가 두 번 포함돼도 한 번만 동작한다', () => {
  const h = harness();
  h.run(); h.run();
  h.flush();
  assert.equal(h.appended.length, 1);
  assert.deepEqual(events(h), ['page_view']);
});

test('이미 다른 gtag.js가 있으면 설치하지 않는다', () => {
  const h = harness({ existingGtag: true });
  h.run(); h.flush();
  assert.equal(h.appended.length, 0);
  assert.equal(h.window.dataLayer, undefined);
});

test('localhost에서는 전송하지 않고 기록만 남긴다', () => {
  const h = harness({ href: 'http://localhost:8431/stories/' });
  h.run(); h.flush();
  assert.equal(h.appended.length, 0);
  assert.equal(h.window.dataLayer, undefined);
  assert.equal(h.window.__malsumAnalytics.log[0][1].content_group, '이야기');
});

test('GPC·Do Not Track·수집 거부 설정을 따른다', () => {
  for (const opts of [{ nav: { globalPrivacyControl: true } }, { nav: { doNotTrack: '1' } }, { storage: { 'malsum.analytics.optout': '1' } }]) {
    const h = harness(opts);
    h.run(); h.flush();
    assert.equal(h.appended.length, 0);
    assert.equal(h.window['ga-disable-G-DQVZNY3GMH'], true);
    assert.equal(h.window.__malsumAnalytics.enabled, false);
  }
});

test('예술성경 해시 경로 이동을 가상 페이지로 세고, 일반 앵커는 세지 않는다', () => {
  const h = harness({ href: 'https://www.malsumforest.com/art-bible/', title: '내 손안의 예술성경' });
  h.run(); h.flush();
  h.go('#/w/the-sower'); h.setTitle('내 손안의 예술성경 · 씨 뿌리는 사람');
  h.fire('window', 'hashchange'); h.fire('window', 'popstate'); h.flush();
  h.go('#notes');
  h.fire('window', 'hashchange'); h.fire('window', 'popstate'); h.flush();
  h.go('#/');
  h.fire('window', 'hashchange'); h.flush();
  const pvs = [...h.window.__malsumAnalytics.log].filter(([n]) => n === 'page_view').map(([, p]) => p);
  assert.deepEqual(pvs.map(p => p.page_location), [
    'https://www.malsumforest.com/art-bible/',
    'https://www.malsumforest.com/art-bible/#/w/the-sower',
    'https://www.malsumforest.com/art-bible/'
  ]);
  assert.equal(pvs[1].page_title, '내 손안의 예술성경 · 씨 뿌리는 사람');
  assert.equal(pvs[1].page_referrer, 'https://www.malsumforest.com/art-bible/');
  // 해시 이동 page_view만 실제로 전송된다.
  const sent = [...h.window.dataLayer].filter(args => args[0] === 'event' && args[1] === 'page_view');
  assert.equal(sent.length, 2);
});

test('pushState는 세고 replaceState(읽기 위치 저장)는 세지 않는다', () => {
  const h = harness({ href: 'https://www.malsumforest.com/bible-literary-map/reader.html' });
  h.run(); h.flush();
  h.window.history.replaceState(null, '', '#GEN-1'); h.flush();
  h.window.history.pushState(null, '', '/bible-literary-map/'); h.flush();
  assert.deepEqual(events(h), ['page_view', 'page_view']);
});

test('부크크·교보문고 구매 링크 클릭을 도서명과 함께 남긴다', () => {
  const h = harness({ href: 'https://www.malsumforest.com/books/' });
  h.run(); h.flush();
  h.fire('document', 'click', link('https://bookk.co.kr/bookStore/abc', '부크크에서 구매하기 ↗', '두려움과 믿음'));
  h.fire('document', 'click', link('https://product.kyobobook.co.kr/detail/S000221331239', '교보문고에서 구매하기 ↗', '투명한 호수'));
  const clicks = [...h.window.__malsumAnalytics.log].filter(([n]) => n === 'book_purchase_click').map(([, p]) => p);
  assert.equal(clicks.length, 2);
  assert.equal(clicks[0].store, 'bookk');
  assert.equal(clicks[0].book_title, '두려움과 믿음');
  assert.equal(clicks[0].link_text, '부크크에서 구매하기');
  assert.equal(clicks[1].store, 'kyobo');
  assert.equal(clicks[1].content_group, '책');
});

test('유튜브 영상·채널 링크 클릭을 구분해 남기고, 연타는 한 번만 센다', () => {
  const h = harness();
  h.run(); h.flush();
  const video = link('https://www.youtube.com/watch?v=XbXvCZfiOVM', '음악 듣기');
  h.fire('document', 'click', video);
  h.fire('document', 'click', video);
  h.fire('document', 'click', link('https://youtu.be/abc123', '짧은 주소'));
  h.fire('document', 'click', link('https://www.youtube.com/@%EC%83%9D%EB%AA%85%EC%88%B2-%EA%B5%90%ED%9A%8C', '생명숲교회 유튜브'));
  h.fire('document', 'click', link('https://www.biblegateway.com/passage/', '성경 본문'));
  const yt = [...h.window.__malsumAnalytics.log].filter(([n]) => n === 'youtube_click').map(([, p]) => p);
  assert.equal(yt.length, 3);
  assert.equal(yt[0].video_id, 'XbXvCZfiOVM');
  assert.equal(yt[1].video_id, 'abc123');
  assert.equal(yt[2].youtube_type, 'channel');
  assert.equal(yt[2].youtube_channel, '@생명숲-교회');
  assert.equal(events(h).length, 4); // page_view + 유튜브 3회, 성경 본문 링크는 제외
});
