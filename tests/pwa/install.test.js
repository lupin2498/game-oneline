'use strict';
// Gói PWA chạy thật trên Chromium. Gói được giải nén rồi đặt dưới một thư mục con (như GitHub Pages: /ten-repo/), sau đó:
//  - Chromium tự đánh giá trang có "cài được" không (đúng tiêu chí trình duyệt dùng để cho hiện nút Cài đặt);
//  - trang cài đặt hiện nút khi trình duyệt báo cài được, bấm nút là gọi hộp thoại cài của trình duyệt;
//  - CÀI THẬT qua giao thức DevTools, mở app vừa cài, tắt mạng chơi thử, gỡ cài đặt.
// (Trang cài đặt hướng dẫn đúng theo từng loại máy hay không: tests/web/install-page.test.js, chạy trên cả ba nhân trình duyệt.)
// Mặc định test tự dựng gói từ mã nguồn hiện tại; đặt PWA_ZIP=<tệp zip> để test đúng một gói có sẵn (vd gói trong dist/).
const H = require('../lib/harness');
const fs = require('fs'), path = require('path'), os = require('os');
const { execFileSync } = require('child_process');
const playwright = require('playwright');

const BASE = '/game-oneline/';

// Giải nén gói cần test vào tests/.out/pwa-pkg/site
function prepareSite() {
  const work = path.join(H.OUT, 'pwa-pkg'), site = path.join(work, 'site');
  fs.rmSync(work, { recursive: true, force: true }); fs.mkdirSync(work, { recursive: true });
  if (process.env.PWA_ZIP) {
    execFileSync('python3', ['-c', 'import sys, zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])', path.resolve(process.env.PWA_ZIP), site]);
    return { site: site, from: process.env.PWA_ZIP };
  }
  execFileSync('bash', [path.join(H.ROOT, 'tools', 'build-pwa.sh')], { env: Object.assign({}, process.env, { OUT: work, SITE: site }), stdio: 'pipe' });
  return { site: site, from: 'mã nguồn hiện tại' };
}

// Khung nào của trang cài đặt đang hiện + bố cục có vỡ không
function pageState() {
  var de = document.documentElement, small = [], out = [];
  var shown = Array.prototype.filter.call(document.querySelectorAll('.state'), function (s) { return getComputedStyle(s).display !== 'none'; })
    .map(function (s) { return s.id; });
  Array.prototype.forEach.call(document.querySelectorAll('button, a.btn'), function (el) {
    var r = el.getBoundingClientRect();
    if (!r.width && !r.height) return;                                   // đang ẩn
    if (r.height < 44) small.push((el.id || el.textContent.trim()) + ' cao ' + Math.round(r.height));
    if (r.left < 0 || r.right > de.clientWidth + 0.5) out.push(el.id || el.textContent.trim());
  });
  return { shown: shown, cls: de.className, over: de.scrollWidth > de.clientWidth, small: small, out: out,
    android: !!document.querySelector('#sManual .for-android') && getComputedStyle(document.querySelector('#sManual .for-android')).display !== 'none',
    desktop: !!document.querySelector('#sManual .for-desktop') && getComputedStyle(document.querySelector('#sManual .for-desktop')).display !== 'none' };
}
const layoutOk = function (s) { return !s.over && !s.small.length && !s.out.length; };

H.main('Gói PWA trên Chromium', async function (t, cleanup) {
  if (H.BROWSER !== 'chromium') { console.log('SKIP  cài PWA chỉ kiểm được trên Chromium'); return; }
  // Chốt chặn: cả bài bình thường chạy dưới nửa phút; quá 4 phút là có chỗ treo -> báo lỗi chứ không đứng mãi
  setTimeout(function () { console.log('FAIL  Bài test chạy quá 4 phút (treo ở bước ngay sau dòng kết quả cuối cùng phía trên)'); process.exit(1); }, 240000).unref();
  const pkg = prepareSite();
  console.log('Gói đang test: ' + pkg.from + ' -> đặt tại ' + BASE);
  const srv = await H.serveDir(pkg.site, BASE); cleanup.push(srv.close);
  const START = srv.url + 'index.html', INSTALL = srv.url + 'cai-dat.html';

  // ================= 1. Hồ sơ trình duyệt thường (không ẩn danh): nơi Chromium cho cài ứng dụng web =================
  // Chromium đầy đủ ở chế độ không giao diện ("chromium"); bản headless shell rút gọn không có phần cài ứng dụng web.
  // --bypass-app-banner-engagement-checks: bỏ điều kiện "người dùng đã tương tác với trang 30 giây" để test không phải chờ.
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'oneline-pwa-'));
  cleanup.push(function () { fs.rmSync(profile, { recursive: true, force: true }); });
  const ctx = await playwright.chromium.launchPersistentContext(profile, {
    channel: 'chromium', headless: true, args: ['--bypass-app-banner-engagement-checks'], viewport: { width: 412, height: 860 }
  });
  cleanup.push(function () { return ctx.close(); });
  const errs = [];
  const watch = function (pg, logs) {
    pg.on('pageerror', function (e) { errs.push(e.message); });
    pg.on('console', function (m) { if (logs && m.text().indexOf('[oneline]') === 0) logs.push(m.text()); });
  };
  const pg = ctx.pages()[0] || await ctx.newPage(); const logs = [];
  watch(pg, logs);
  await pg.addInitScript(function () {                 // đếm số lần trang gọi hộp thoại cài của trình duyệt
    window.__prompts = 0;
    if (window.BeforeInstallPromptEvent) {
      var orig = BeforeInstallPromptEvent.prototype.prompt;
      BeforeInstallPromptEvent.prototype.prompt = function () { window.__prompts++; return orig.apply(this, arguments); };
    }
  });
  await pg.goto(INSTALL);
  // Chờ service worker cài xong, tối đa 20 giây (đăng ký hỏng thì lời hứa "ready" không bao giờ xong: không được treo test)
  const swReady = await pg.evaluate(function () {
    return Promise.race([navigator.serviceWorker.ready.then(function () { return true; }), new Promise(function (r) { setTimeout(function () { r(false); }, 20000); })]);
  });
  const cdp = await ctx.newCDPSession(pg);
  const verdict = async function () {
    const inst = await cdp.send('Page.getInstallabilityErrors'), man = await cdp.send('Page.getAppManifest');
    return { errors: inst.installabilityErrors.map(function (e) { return e.errorId; }), manErrors: man.errors.map(function (e) { return e.message; }), manUrl: man.url };
  };
  let v = await verdict();
  t.ok('C01 Chromium đánh giá trang cài đặt: CÀI ĐƯỢC, manifest không lỗi', v.errors.length === 0 && v.manErrors.length === 0 && v.manUrl === srv.url + 'manifest.webmanifest',
    JSON.stringify(v.errors.concat(v.manErrors)) + ' ' + v.manUrl.replace(srv.origin, ''));

  await pg.waitForFunction(function () { return !document.getElementById('sInstall').classList.contains('hide'); }, null, { timeout: 20000 }).catch(function () {});
  let st = await pg.evaluate(pageState);
  t.ok('C02 Trình duyệt báo cài được -> trang cài đặt hiện nút "Cài đặt"', st.shown.join() === 'sInstall' && await pg.isEnabled('#bInstall') && layoutOk(st), JSON.stringify(st.shown) + ' ' + logs.join(' | '));
  await pg.screenshot({ path: path.join(H.OUT, 'pwa-cai-dat-nut.png') });

  const reg = await pg.evaluate(async function () {
    var r = await navigator.serviceWorker.getRegistration(), ks = await caches.keys(), urls = [];
    if (ks.length) urls = (await (await caches.open(ks[0])).keys()).map(function (q) { return new URL(q.url).pathname; }).sort();
    return { scope: r && r.scope, cache: ks, urls: urls };
  });
  const need = ['', 'index.html', 'manifest.webmanifest', 'firebase-config.js', 'lib/online.js', 'privacy.html', 'icons/icon-192.png'].map(function (f) { return BASE + f; });
  t.ok('C03 Service worker cài xong, chỉ phủ thư mục của game và đã lưu sẵn đủ tệp', swReady && reg.scope === srv.url && reg.cache.length === 1 && need.every(function (u) { return reg.urls.indexOf(u) >= 0; }),
    (swReady ? '' : 'KHÔNG cài xong sau 20 giây; ') + (reg.scope || 'không có').replace(srv.origin, '') + ', ' + (reg.cache[0] || 'chưa có bộ lưu') + ': ' + reg.urls.length + ' tệp');

  // Bấm nút thật. Chế độ không giao diện không có ai bấm "Cài đặt" trong hộp thoại nên trình duyệt coi như người dùng huỷ,
  // rồi báo cài được lần nữa: nút phải bấm lại được (không kẹt ở trạng thái mờ).
  await pg.click('#bInstall');
  await pg.waitForFunction(function () { return window.__prompts >= 1 && !document.getElementById('bInstall').disabled; }, null, { timeout: 15000 }).catch(function () {});
  st = await pg.evaluate(pageState);
  const prompts = await pg.evaluate(function () { return window.__prompts; });
  t.ok('C04 Bấm "Cài đặt": gọi hộp thoại cài của trình duyệt; người dùng huỷ thì nút bấm lại được', prompts === 1 && st.shown.join() === 'sInstall' && await pg.isEnabled('#bInstall'), 'gọi ' + prompts + ' lần, khung ' + st.shown.join());

  // Mới ghé trang cài đặt, CHƯA mở game lần nào: tắt mạng vẫn phải chơi được (đây là tình huống ngay sau khi cài)
  await ctx.setOffline(true);
  const off = await ctx.newPage(); watch(off);
  await off.goto(START).catch(function () {});
  await off.waitForSelector('#bStart', { timeout: 15000 }).catch(function () {});
  const offInfo = await off.evaluate(function () { return { title: document.title, start: !!document.getElementById('bStart'), online: typeof window.Online, ctl: !!navigator.serviceWorker.controller }; }).catch(function (e) { return { err: e.message }; });
  if (offInfo.start) { await off.click('#bStart'); await off.waitForSelector('#pStart', { state: 'hidden', timeout: 5000 }).catch(function () {}); }
  const playing = offInfo.start && !(await off.locator('#pStart').isVisible());
  await off.goto(srv.url).catch(function () {});
  const dirTitle = await off.title().catch(function () { return ''; });
  await ctx.setOffline(false); await off.close();
  t.ok('C05 Vừa ghé trang cài đặt (chưa mở game) rồi mất mạng: game vẫn mở và chơi được', offInfo.title === 'Đường Kẻ Một Nét' && offInfo.online === 'object' && offInfo.ctl && playing && dirTitle === 'Đường Kẻ Một Nét',
    JSON.stringify(offInfo) + ', bấm Bắt đầu: ' + playing + ', mở bằng địa chỉ thư mục: ' + dirTitle);

  // ---- cài thật ----
  const bs = await ctx.browser().newBrowserCDPSession();
  const state = function () { return bs.send('PWA.getOsAppState', { manifestId: START }).then(function () { return 'đã cài'; }, function (e) { return /Unknown web-app/.test(e.message) ? 'chưa cài' : 'lỗi: ' + e.message; }); };
  const before = await state();
  let installErr = '';
  await bs.send('PWA.install', { manifestId: START, installUrlOrBundleUrl: INSTALL }).catch(function (e) { installErr = e.message; });
  const after = await state();
  t.ok('C06 CÀI THẬT vào Chromium (từ trang cài đặt): trình duyệt nhận ứng dụng', before === 'chưa cài' && !installErr && after === 'đã cài', 'trước: ' + before + ', sau: ' + after + (installErr ? ', ' + installErr : ''));

  const opened = ctx.waitForEvent('page', { timeout: 20000 }).catch(function () { return null; });
  let launchErr = '';
  await bs.send('PWA.launch', { manifestId: START }).catch(function (e) { launchErr = e.message; });
  const app = await opened;
  let appInfo = { err: launchErr || 'không thấy cửa sổ app' };
  if (app) {
    watch(app);
    await app.waitForSelector('#bStart', { timeout: 20000 }).catch(function () {});
    appInfo = await app.evaluate(function () { return { url: location.href, title: document.title, start: !!document.getElementById('bStart'), ctl: !!navigator.serviceWorker.controller }; }).catch(function (e) { return { err: e.message }; });
  }
  t.ok('C07 Mở app vừa cài: vào thẳng trang game (start_url), service worker đang phục vụ', appInfo.url === START && appInfo.title === 'Đường Kẻ Một Nét' && appInfo.start && appInfo.ctl, JSON.stringify(appInfo).replace(srv.origin, ''));

  let offApp = { err: 'không có cửa sổ app' };
  if (app) {
    await ctx.setOffline(true);
    await app.reload().catch(function () {});
    await app.waitForSelector('#bStart', { timeout: 15000 }).catch(function () {});
    offApp = await app.evaluate(function () { return { title: document.title, start: !!document.getElementById('bStart') }; }).catch(function (e) { return { err: e.message }; });
    if (offApp.start) {
      await app.click('#bStart'); await app.waitForSelector('#pStart', { state: 'hidden', timeout: 5000 }).catch(function () {});
      offApp.playing = !(await app.locator('#pStart').isVisible());
    }
    await ctx.setOffline(false);
    await app.close();
  }
  t.ok('C08 App đã cài, tắt mạng rồi mở lại: vẫn chơi được', offApp.title === 'Đường Kẻ Một Nét' && offApp.playing === true, JSON.stringify(offApp));

  let unErr = '';
  await bs.send('PWA.uninstall', { manifestId: START }).catch(function (e) { unErr = e.message; });
  const gone = await state();
  t.ok('C09 Gỡ cài đặt được', !unErr && gone === 'chưa cài', gone + (unErr ? ', ' + unErr : ''));

  // Trang game cũng phải đạt tiêu chí cài (người chơi có thể cài thẳng từ menu trình duyệt khi đang ở trang game)
  await pg.goto(START); await pg.waitForSelector('#bStart');
  v = await verdict();
  t.ok('C10 Chromium đánh giá trang game: CÀI ĐƯỢC', v.errors.length === 0 && v.manErrors.length === 0, JSON.stringify(v.errors.concat(v.manErrors)));

  const outside = srv.hits.filter(function (h) { return h.indexOf(BASE) !== 0; });
  t.ok('C11 Mọi yêu cầu đều nằm trong thư mục của game, không tệp nào 404, không lỗi JS', outside.length === 0 && srv.miss.length === 0 && errs.length === 0,
    'ngoài thư mục: ' + (outside.join(',') || '-') + '; 404: ' + (srv.miss.join(',') || '-') + '; lỗi JS: ' + (errs.join(' | ') || '-'));
  await ctx.close();
});
