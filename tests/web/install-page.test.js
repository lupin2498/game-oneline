'use strict';
// Trang cài đặt của bản PWA (cai-dat.html): hiện đúng hướng dẫn theo từng loại máy, bố cục không vỡ ở mọi bề rộng màn hình.
// Chạy trên cả Chromium, Firefox và WebKit (nhân của Safari — trình duyệt mà người dùng iPhone sẽ mở trang này).
// Phần "trình duyệt có cho cài không, cài thật ra sao" nằm ở tests/pwa/install.test.js (chỉ Chromium).
const H = require('../lib/harness');
const path = require('path');

const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.6478.54 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
  fbIos: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21A329 [FBAN/FBIOS;FBAV/440.0.0.30.108;FBBV/1;FBDV/iPhone14,5]',
  zaloAndroid: 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36 Zalo android/24060001 ZaloTheme/light ZaloLanguage/vi',
  webview: 'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/UQ1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.0.0 Mobile Safari/537.36',
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  firefoxAndroid: 'Mozilla/5.0 (Android 14; Mobile; rv:127.0) Gecko/127.0 Firefox/127.0',
  desktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
};
const WIDTHS = [[320, 568], [360, 740], [412, 860], [768, 1024], [1280, 800]];

// Khung nào của trang đang hiện + bố cục có vỡ không (tràn ngang, nút thấp hơn 44 px khó bấm, nút lọt ra ngoài màn hình)
function pageState() {
  var de = document.documentElement, small = [], out = [];
  var seen = function (el) { return !!el && getComputedStyle(el).display !== 'none'; };
  var shown = Array.prototype.filter.call(document.querySelectorAll('.state'), seen).map(function (s) { return s.id; });
  Array.prototype.forEach.call(document.querySelectorAll('button, a.btn'), function (el) {
    var r = el.getBoundingClientRect();
    if (!r.width && !r.height) return;                                   // đang ẩn
    if (r.height < 44) small.push((el.id || el.textContent.trim()) + ' cao ' + Math.round(r.height));
    if (r.left < 0 || r.right > de.clientWidth + 0.5) out.push(el.id || el.textContent.trim());
  });
  return { shown: shown, over: de.scrollWidth > de.clientWidth, small: small, out: out,
    android: seen(document.querySelector('#sManual .for-android')), desktop: seen(document.querySelector('#sManual .for-desktop')) };
}
const layoutOk = function (s) { return !s.over && !s.small.length && !s.out.length; };

// Các đoạn chạy trong trang TRƯỚC script của trang, để giả một loại máy / một tình huống
const noInstallEvent = function () { delete Window.prototype.onbeforeinstallprompt; delete window.onbeforeinstallprompt; };
const hasInstallEvent = function () { if (!('onbeforeinstallprompt' in window)) window.onbeforeinstallprompt = null; };
const ipadOS = function () {                      // iPadOS tự xưng là máy Mac, chỉ khác ở chỗ có màn cảm ứng
  Object.defineProperty(Navigator.prototype, 'platform', { configurable: true, get: function () { return 'MacIntel'; } });
  Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { configurable: true, get: function () { return 5; } });
};
const clipboardOk = function () {
  Object.defineProperty(Navigator.prototype, 'clipboard', { configurable: true, get: function () { return { writeText: function (x) { window.__copied = x; return Promise.resolve(); } }; } });
};
const clipboardNone = function () { Object.defineProperty(Navigator.prototype, 'clipboard', { configurable: true, get: function () { return undefined; } }); };
// Sự kiện "cài được" giả (hộp thoại cài thật không bấm được khi chạy tự động): window.__fire() bắn sự kiện, kết quả hỏi = outcome
const fakeInstall = function (outcome) {
  window.__fire = function () {
    var e = new Event('beforeinstallprompt', { cancelable: true });
    e.prompt = function () { window.__asked = (window.__asked || 0) + 1; };
    e.userChoice = Promise.resolve({ outcome: outcome });
    window.dispatchEvent(e); return e.defaultPrevented;
  };
};
const asInstalledApp = function () {              // app đã cài: trình duyệt trả lời "đúng" cho (display-mode: standalone)
  var real = window.matchMedia.bind(window);
  window.matchMedia = function (q) {
    if (!/display-mode:\s*standalone/.test(q)) return real(q);
    return { matches: true, media: q, addListener: function () {}, removeListener: function () {}, addEventListener: function () {}, removeEventListener: function () {} };
  };
};
const insecure = function () { Object.defineProperty(window, 'isSecureContext', { configurable: true, get: function () { return false; } }); };
const iosHomeScreen = function () { Object.defineProperty(Navigator.prototype, 'standalone', { configurable: true, get: function () { return true; } }); };

H.main('Trang cài đặt PWA', async function (t, cleanup) {
  const srv = await H.serve({ instrument: false }); cleanup.push(srv.close);
  const browser = await H.launch(); cleanup.push(function () { return browser.close(); });
  const INSTALL = srv.url + '/cai-dat.html', START = srv.url + '/index.html';

  // open(ua, [đoạn chạy trước, ...], tuỳ chọn) -> trang cài đặt đã mở; p._logs = lần lượt các khung trang đã chuyển qua
  const open = async function (ua, inits, opts, url) {
    const c = await browser.newContext(Object.assign({ viewport: { width: 390, height: 844 }, userAgent: ua, serviceWorkers: 'block' }, opts || {}));
    const p = await c.newPage(); p._errs = []; p._logs = [];
    p.on('pageerror', function (e) { p._errs.push(e.message); });
    p.on('console', function (m) { if (m.text().indexOf('[oneline] install state=') === 0) p._logs.push(m.text().slice(24)); });
    for (const init of inits || []) { if (Array.isArray(init)) await p.addInitScript(init[0], init[1]); else await p.addInitScript(init); }
    await p.goto(url || INSTALL);
    return p;
  };
  // Chờ tới khi một khung của trang hiện ra (không dùng khoảng chờ cố định: máy CI chậm bất thường cũng không sai kết quả)
  const until = function (p, id, ms) {
    return p.waitForFunction(function (x) { return !document.getElementById(x).classList.contains('hide'); }, id, { timeout: ms || 10000 }).catch(function () {});
  };
  // Một ca: đúng khung hiện ra, bố cục không vỡ ở mọi bề rộng, không lỗi JS
  const check = async function (label, p, want, extra) {
    await until(p, want);
    const s = await p.evaluate(pageState); const bad = [];
    for (const wh of WIDTHS) {
      await p.setViewportSize({ width: wh[0], height: wh[1] });
      const l = await p.evaluate(pageState);
      if (!layoutOk(l)) bad.push(wh[0] + 'px: ' + JSON.stringify({ tran: l.over, nho: l.small, lot: l.out }));
    }
    t.ok(label, s.shown.join() === want && bad.length === 0 && p._errs.length === 0 && (!extra || extra(s)),
      'khung ' + s.shown.join() + (bad.length ? '; bố cục: ' + bad.join(' ') : '') + (p._errs.length ? '; lỗi JS: ' + p._errs.join('|') : ''));
    return s;
  };
  const done = function (p) { return p.context().close(); };

  // ---------- iPhone / iPad ----------
  let p = await open(UA.iphone);
  await check('IP01 iPhone (Safari): hướng dẫn Chia sẻ -> Thêm vào Màn hình chính', p, 'sIos');
  await p.setViewportSize({ width: 390, height: 844 });
  await p.screenshot({ path: path.join(H.OUT, 'pwa-cai-dat-iphone-' + H.BROWSER + '.png') });
  await done(p);
  p = await open(UA.iphoneChrome);
  await check('IP02 iPhone (Chrome): cũng hướng dẫn Thêm vào Màn hình chính', p, 'sIos'); await done(p);
  p = await open(UA.ipad, [ipadOS]);
  await check('IP03 iPad (tự xưng là máy Mac): vẫn nhận ra và hướng dẫn kiểu iOS', p, 'sIos'); await done(p);

  // ---------- trình duyệt nhúng trong app khác ----------
  p = await open(UA.fbIos, [clipboardOk]);
  await check('IP04 Trình duyệt trong app Facebook (iPhone): báo phải mở bằng Safari / Chrome', p, 'sInApp');
  await p.click('#bCopy');
  await p.waitForFunction(function () { return document.getElementById('bCopy').textContent === 'Đã chép link'; }, null, { timeout: 5000 }).catch(function () {});
  const copied = await p.evaluate(function () { return { text: window.__copied, label: document.getElementById('bCopy').textContent }; });
  t.ok('IP05 Nút "Chép link" chép đúng địa chỉ trang cài đặt', copied.text === INSTALL && copied.label === 'Đã chép link', JSON.stringify(copied).replace(srv.url, ''));
  await done(p);
  p = await open(UA.zaloAndroid, [clipboardNone]);
  await check('IP06 Trình duyệt trong app Zalo (Android): báo phải mở bằng trình duyệt', p, 'sInApp');
  await p.click('#bCopy');
  await p.waitForFunction(function () { return !document.getElementById('link').classList.contains('hide'); }, null, { timeout: 5000 }).catch(function () {});
  const box = await p.evaluate(function () { var i = document.getElementById('link'); return { shown: getComputedStyle(i).display !== 'none', value: i.value }; });
  t.ok('IP07 Máy không cho chép tự động: hiện sẵn link để chép tay', box.shown && box.value === INSTALL, JSON.stringify(box).replace(srv.url, ''));
  await done(p);
  p = await open(UA.webview);
  await check('IP08 WebView của một app Android bất kỳ: báo phải mở bằng trình duyệt', p, 'sInApp'); await done(p);

  // ---------- trình duyệt không có sự kiện cài / không báo cài được ----------
  p = await open(UA.firefoxAndroid, [noInstallEvent]);
  await check('IP09 Firefox trên Android (không có sự kiện cài): chỉ ngay cách cài bằng menu, đúng phần Android', p, 'sManual',
    function (s) { return p._logs.join() === 'sManual' && s.android && !s.desktop; });
  await done(p);
  p = await open(UA.desktop, [hasInstallEvent], { viewport: { width: 1280, height: 800 } });
  await until(p, 'sManual', 15000);
  await check('IP10 Trình duyệt có sự kiện cài nhưng không báo cài được (vd cửa sổ ẩn danh, đã cài rồi): báo đang kiểm tra, vài giây sau chỉ cách cài bằng menu, đúng phần máy tính',
    p, 'sManual', function (s) { return p._logs.join() === 'sWait,sManual' && s.desktop && !s.android; });
  await done(p);

  // ---------- trình duyệt báo cài được ----------
  p = await open(UA.android, [hasInstallEvent, [fakeInstall, 'accepted']]);
  const prevented = await p.evaluate(function () { return window.__fire(); });
  const st = await check('IP11 Trình duyệt báo cài được: hiện nút "Cài đặt" (và chặn thanh mời cài mặc định của trình duyệt)', p, 'sInstall', function () { return prevented; });
  await p.setViewportSize({ width: 390, height: 844 });
  await p.click('#bInstall'); await until(p, 'sDone');
  let s2 = await p.evaluate(pageState);
  t.ok('IP12 Bấm "Cài đặt" rồi đồng ý: gọi hộp thoại của trình duyệt đúng một lần, trang báo "Đã cài xong"',
    st.shown.join() === 'sInstall' && s2.shown.join() === 'sDone' && (await p.evaluate(function () { return window.__asked; })) === 1 && layoutOk(s2), s2.shown.join());
  await p.screenshot({ path: path.join(H.OUT, 'pwa-cai-dat-xong-' + H.BROWSER + '.png') });
  await done(p);
  p = await open(UA.android, [hasInstallEvent, [fakeInstall, 'dismissed']]);
  await p.evaluate(function () { return window.__fire(); });
  await until(p, 'sInstall');
  await p.click('#bInstall'); await until(p, 'sManual', 15000);
  s2 = await p.evaluate(pageState);
  t.ok('IP13 Người chơi huỷ và trình duyệt không cho hỏi lại: chuyển sang chỉ cách cài bằng menu', s2.shown.join() === 'sManual' && s2.android, s2.shown.join());
  await done(p);
  p = await open(UA.android, [hasInstallEvent, [fakeInstall, 'dismissed']]);
  await p.evaluate(function () { return window.__fire(); });
  await until(p, 'sInstall');
  await p.click('#bInstall');
  await p.waitForFunction(function () { return document.getElementById('bInstall').disabled; }, null, { timeout: 5000 }).catch(function () {});
  const locked = await p.isDisabled('#bInstall');
  await p.evaluate(function () { return window.__fire(); });            // trình duyệt cho hỏi lại ngay (hành vi thường gặp của Chrome)
  await p.waitForTimeout(3200);                                         // quá mốc 2,5 giây mà trang dùng để chuyển sang hướng dẫn bằng menu
  s2 = await p.evaluate(pageState);
  t.ok('IP14 Người chơi huỷ, trình duyệt cho hỏi lại: nút "Cài đặt" bấm lại được, không bị đẩy sang hướng dẫn bằng menu',
    locked && s2.shown.join() === 'sInstall' && await p.isEnabled('#bInstall'), 'lúc đang hỏi nút bị khoá: ' + locked + ', sau đó khung ' + s2.shown.join());
  await done(p);
  p = await open(UA.android, [hasInstallEvent]);
  await p.evaluate(function () { window.dispatchEvent(new Event('appinstalled')); });
  await until(p, 'sDone');
  s2 = await p.evaluate(pageState);
  t.ok('IP15 Cài bằng menu của trình duyệt (sự kiện appinstalled): trang cũng báo "Đã cài xong"', s2.shown.join() === 'sDone', s2.shown.join());
  await done(p);

  // ---------- mở trang cài đặt từ chính app đã cài (máy lưu lối tắt tới trang này): phải vào thẳng game ----------
  p = await open(UA.android, [asInstalledApp]);
  await p.waitForURL(START, { timeout: 10000 }).catch(function () {});
  const viaAndroid = p.url(); await done(p);
  p = await open(UA.iphone, [iosHomeScreen]);
  await p.waitForURL(START, { timeout: 10000 }).catch(function () {});
  t.ok('IP16 Mở trang cài đặt từ app đã cài (Android / máy tính và iPhone): tự vào thẳng game', viaAndroid === START && p.url() === START,
    viaAndroid.replace(srv.url, '') + ' | ' + p.url().replace(srv.url, ''));
  await done(p);

  // ---------- mở sai chỗ: từ tệp trên máy (giải nén gói rồi bấm đúp), hoặc qua địa chỉ không có HTTPS ----------
  const seenWhy = function () { return ['whyFile', 'whyHttp'].filter(function (id) { return getComputedStyle(document.getElementById(id)).display !== 'none'; }).join(); };
  p = await open(UA.desktop, [hasInstallEvent], null, 'file://' + path.join(H.ROOT, 'cai-dat.html'));
  let why = '';
  await check('IP20 Mở trang cài đặt từ tệp trên máy (file://): nói rõ chưa cài được, phải đưa lên mạng', p, 'sNoHost', function () { return true; });
  why = await p.evaluate(seenWhy);
  await p.click('#aPlay'); await p.waitForSelector('#bStart', { timeout: 15000 }).catch(function () {});
  t.ok('IP21 …và chỉ đúng lý do (mở từ tệp); nút "Chơi ngay" vẫn mở được game từ tệp', why === 'whyFile' && /^file:.*\/index\.html$/.test(p.url()) && await p.locator('#bStart').isVisible(), why + ' | ' + p.url().replace(H.ROOT, ''));
  await done(p);
  p = await open(UA.android, [hasInstallEvent, insecure]);
  await check('IP22 Mở qua địa chỉ không có HTTPS: nói rõ trình duyệt không cho cài, cần địa chỉ https', p, 'sNoHost', function () { return true; });
  why = await p.evaluate(seenWhy);
  t.ok('IP23 …và chỉ đúng lý do (không có HTTPS)', why === 'whyHttp', why);
  await done(p);

  // ---------- tắt JavaScript; link vào game ----------
  p = await open(UA.android, null, { javaScriptEnabled: false });
  const nojs = await p.locator('#sManual').isVisible() && await p.locator('#sManual .for-android').isVisible() && await p.locator('#sManual .for-desktop').isVisible() &&
    !(await p.locator('#sInstall').isVisible()) && !(await p.locator('#sIos').isVisible()) && (await p.getAttribute('#aPlay', 'href')) === 'index.html';
  t.ok('IP17 Trình duyệt tắt JavaScript: vẫn hiện đủ cách cài bằng menu và link vào game', nojs);
  await done(p);
  p = await open(UA.iphone);
  await p.click('#aPlay'); await p.waitForSelector('#bStart', { timeout: 15000 }).catch(function () {});
  t.ok('IP18 Link "Chơi ngay trên trình duyệt" mở game', p.url() === START && await p.locator('#bStart').isVisible(), p.url().replace(srv.url, ''));
  await done(p);

  const missing = srv.hits.filter(function (h) { return !/^\/(index\.html|cai-dat\.html|manifest\.webmanifest|sw\.js|firebase-config\.js|lib\/online\.js|icons\/[a-z0-9-]+\.png)$/.test(h); });
  t.ok('IP19 Trang chỉ hỏi máy chủ những tệp có trong gói PWA', missing.length === 0, missing.join(', '));
});
