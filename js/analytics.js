/* 말씀의 숲 방문 통계 (Google Analytics 4, 무료 gtag.js)
 *
 * - 모든 페이지 <head>에서 한 번만 불러온다. 두 번 포함돼도 한 번만 동작한다.
 * - 페이지를 처음 열 때의 page_view는 Google 태그가 자동으로 보낸다(콘텐츠 그룹 포함).
 *   그 뒤 예술성경(#/w/...) 같은 해시 경로와 pushState 이동만 이 파일이 가상 페이지로 보낸다.
 *   GA 관리 화면의 '향상된 측정 > 브라우저 기록 이벤트 기반 페이지 변경'은 꺼 둔다(중복 방지).
 * - 도서 구매 링크(부크크·교보문고)와 유튜브 링크 클릭을 이벤트로 남긴다.
 * - 운영 도메인에서만 전송한다. 그 밖(localhost 등)에서는 콘솔에만 기록한다.
 * - 브라우저의 GPC·Do Not Track 신호, /privacy/ 페이지의 수집 거부 설정을 따른다.
 * - 광고 신호(Google 신호, 광고 맞춤화)는 쓰지 않는다.
 */
(function (w, d) {
  'use strict';
  if (w.__malsumAnalytics) return; // 중복 포함 방지
  var ID = 'G-DQVZNY3GMH';
  var OPTOUT_KEY = 'malsum.analytics.optout';
  var LIVE_HOST = /^(?:www\.)?malsumforest\.com$/i;
  var nav = w.navigator || {};

  function optedOut() {
    try { return w.localStorage.getItem(OPTOUT_KEY) === '1'; } catch (e) { return false; }
  }
  var privacySignal = nav.globalPrivacyControl === true || nav.doNotTrack === '1' || w.doNotTrack === '1';
  var live = LIVE_HOST.test(w.location.hostname);
  var debug = /[?&]ga_debug=1(?:&|$)/.test(w.location.search);
  var log = [];

  var api = w.__malsumAnalytics = {
    id: ID,
    live: live,
    log: log,
    enabled: false,
    optOut: function () {
      try { w.localStorage.setItem(OPTOUT_KEY, '1'); } catch (e) {}
      w['ga-disable-' + ID] = true;
      api.enabled = false;
    },
    optIn: function () {
      try { w.localStorage.removeItem(OPTOUT_KEY); } catch (e) {}
      w['ga-disable-' + ID] = false;
    },
    isOptedOut: optedOut,
    privacySignal: privacySignal
  };

  if (optedOut() || privacySignal) { w['ga-disable-' + ID] = true; return; }

  /* ---------- 콘텐츠 분류 ---------- */
  var SECTIONS = {
    '': '홈',
    'open-pages': '열린 페이지',
    'stories': '이야기',
    'books': '책',
    'series': '시리즈',
    'art-bible': '예술성경',
    'judebible': '주드성경',
    'bible-literary-map': '성경 문학 지도',
    'word-library': '말씀의 서재',
    'privacy': '안내'
  };
  function section(pathname) {
    var first = (pathname || '/').split('/')[1] || '';
    if (/\.html?$/i.test(first)) first = '';
    return Object.prototype.hasOwnProperty.call(SECTIONS, first) ? SECTIONS[first] : '기타';
  }
  function displayMode() {
    try {
      if (nav.standalone === true || (w.matchMedia && w.matchMedia('(display-mode: standalone)').matches)) return 'pwa';
    } catch (e) {}
    return 'browser';
  }

  var send;
  if (live) {
    // 다른 곳에서 이미 같은 태그를 넣었다면 이중 수집을 막기 위해 여기서 멈춘다.
    if (d.querySelector('script[src*="googletagmanager.com/gtag/js"]')) {
      if (w.console) console.warn('[말씀의 숲 통계] gtag.js가 이미 있어 중복 설치를 건너뜁니다.');
      return;
    }
    w.dataLayer = w.dataLayer || [];
    w.gtag = w.gtag || function () { w.dataLayer.push(arguments); };
    var s = d.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + ID;
    (d.head || d.documentElement).appendChild(s);
    w.gtag('js', new Date());
    // 첫 page_view는 Google 태그가 스스로 보낸다. 태그 설정에 따라 화면 안 config가 무시될 수 있으므로
    // send_page_view:false에 기대지 않고, 첫 화면은 여기서 따로 보내지 않는다(중복 방지).
    w.gtag('set', { content_group: section(w.location.pathname), display_mode: displayMode() });
    var config = {
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_flags: 'SameSite=Lax;Secure'
    };
    if (debug) config.debug_mode = true; // false도 디버그로 취급되므로 필요할 때만 넣는다
    w.gtag('config', ID, config);
    send = function (name, params) { log.push([name, params]); w.gtag('event', name, params); };
  } else {
    // 개발·미리보기 환경: 실제 전송 없이 기록만 남긴다.
    send = function (name, params) {
      log.push([name, params]);
      if (w.console && console.info) console.info('[말씀의 숲 통계 · 미전송]', name, params);
    };
  }
  api.enabled = true;
  api.send = send;

  /* ---------- 페이지 보기 ---------- */
  // 해시 중 '#/'로 시작하는 것만 화면 경로로 본다(예술성경). 문단 앵커·읽기 위치(#P001 등)는 세지 않는다.
  function routeHash() {
    var h = w.location.hash || '';
    return /^#\/./.test(h) ? h : '';
  }
  function cleanSearch() {
    var q = w.location.search.replace(/([?&])ga_debug=1(?=&|$)&?/, '$1').replace(/[?&]$/, '');
    return q;
  }
  function currentLocation() {
    var l = w.location;
    return l.protocol + '//' + l.host + l.pathname + cleanSearch() + routeHash();
  }

  var lastLocation = '';
  var lastSentAt = 0;
  var timer = 0;
  function pageView() {
    timer = 0;
    var loc = currentLocation();
    var now = Date.now();
    if (loc === lastLocation && now - lastSentAt < 2000) return; // 같은 화면 연속 전송 방지
    if (live) w.gtag('set', { content_group: section(w.location.pathname) });
    var params = {
      page_location: loc,
      page_title: d.title,
      content_group: section(w.location.pathname),
      display_mode: displayMode()
    };
    var ref = lastLocation || d.referrer;
    if (ref) params.page_referrer = ref;
    lastLocation = loc;
    lastSentAt = now;
    send('page_view', params);
  }
  // 화면 전환 직후에는 제목이 늦게 바뀌므로(예술성경 작품 불러오기) 잠시 기다렸다 보낸다.
  function schedulePageView(delay) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(pageView, delay);
  }

  // 첫 화면: 운영 도메인에서는 Google 태그가 자동 전송하므로 기록만 하고, 개발 환경에서는 콘솔에 남긴다.
  (function initialView() {
    lastLocation = currentLocation();
    lastSentAt = Date.now();
    var params = {
      page_location: lastLocation,
      page_title: d.title,
      content_group: section(w.location.pathname),
      display_mode: displayMode(),
      automatic: true
    };
    log.push(['page_view', params]);
    if (!live && w.console && console.info) console.info('[말씀의 숲 통계 · 미전송]', 'page_view', params);
  })();

  w.addEventListener('hashchange', function () {
    if (routeHash() || /^#\/?$/.test(w.location.hash) && lastLocation.indexOf('#/') > -1) schedulePageView(800);
  });
  w.addEventListener('popstate', function () {
    if (currentLocation() !== lastLocation) schedulePageView(800);
  });
  if (w.history && typeof w.history.pushState === 'function') {
    var push = w.history.pushState;
    w.history.pushState = function () {
      var result = push.apply(this, arguments);
      if (currentLocation() !== lastLocation) schedulePageView(800);
      return result;
    };
    // replaceState는 읽기 위치 저장(성경 문학 지도)에 쓰이므로 페이지 보기로 세지 않는다.
  }
  // 앞으로 가기/뒤로 가기 캐시(bfcache)에서 다시 보일 때도 한 번 센다.
  w.addEventListener('pageshow', function (event) {
    if (event.persisted) { lastLocation = ''; schedulePageView(0); }
  });
  w.addEventListener('appinstalled', function () {
    send('pwa_install', { content_group: section(w.location.pathname) });
  });

  /* ---------- 외부 링크 클릭 ---------- */
  function clip(value, max) {
    var t = String(value || '').replace(/[\s↗→]+/g, ' ').trim();
    return t.length > max ? t.slice(0, max) : t;
  }
  function text(el, max) {
    return clip(el && (el.getAttribute('aria-label') || el.textContent), max);
  }
  function bookTitle(a) {
    var box = a.closest('[data-book-title]');
    if (box) return clip(box.getAttribute('data-book-title'), 100);
    box = a.closest('article, li, .book, .book-card, .detail-hero, .detail-publication, .detail-purchase, section');
    var h = box && box.querySelector('h1, h2, h3, h4');
    if (!h || /구매|purchase/i.test(h.textContent)) h = d.querySelector('h1');
    return clip(h && h.textContent, 100);
  }
  function store(host) {
    if (/(^|\.)bookk\.co\.kr$/i.test(host)) return 'bookk';
    if (/(^|\.)kyobobook\.co\.kr$/i.test(host)) return 'kyobo';
    return '';
  }
  function youtube(url) {
    var host = url.hostname.toLowerCase();
    if (!/(^|\.)youtube\.com$|(^|\.)youtube-nocookie\.com$|^youtu\.be$/.test(host)) return null;
    var info = { type: 'other', video_id: '', channel: '' };
    if (host === 'youtu.be') { info.type = 'video'; info.video_id = url.pathname.slice(1).split('/')[0]; }
    else if (url.searchParams.get('v')) { info.type = 'video'; info.video_id = url.searchParams.get('v'); }
    else if (/^\/(?:shorts|embed|live)\/[^/]+/.test(url.pathname)) { info.type = 'video'; info.video_id = url.pathname.split('/')[2]; }
    else if (/^\/(?:@|c\/|channel\/|user\/)/.test(url.pathname)) {
      info.type = 'channel';
      try { info.channel = decodeURIComponent(url.pathname.split('/').filter(Boolean).slice(0, 2).join('/')); } catch (e) { info.channel = url.pathname; }
    } else if (url.searchParams.get('list')) { info.type = 'playlist'; }
    return info;
  }

  var lastClick = { el: null, at: 0 };
  function onClick(event) {
    if (event.type === 'auxclick' && event.button !== 1) return; // 가운데 버튼(새 탭)만
    var a = event.target && event.target.closest && event.target.closest('a[href]');
    if (!a) return;
    var now = Date.now();
    if (lastClick.el === a && now - lastClick.at < 800) return; // 같은 링크 연타 중복 방지
    var url;
    try { url = new URL(a.href, w.location.href); } catch (e) { return; }
    if (!/^https?:$/.test(url.protocol)) return;
    var shop = store(url.hostname);
    var yt = shop ? null : youtube(url);
    if (!shop && !yt) return;
    lastClick = { el: a, at: now };
    var base = {
      link_url: url.href.slice(0, 300),
      link_text: text(a, 100),
      link_domain: url.hostname,
      content_group: section(w.location.pathname)
    };
    if (shop) {
      base.store = shop;
      base.book_title = bookTitle(a);
      send('book_purchase_click', base);
    } else {
      base.youtube_type = yt.type;
      if (yt.video_id) base.video_id = yt.video_id.slice(0, 40);
      if (yt.channel) base.youtube_channel = yt.channel.slice(0, 100);
      send('youtube_click', base);
    }
  }
  d.addEventListener('click', onClick, true);
  d.addEventListener('auxclick', onClick, true);
})(window, document);
