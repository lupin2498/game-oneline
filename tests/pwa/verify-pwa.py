#!/usr/bin/env python3
"""Kiểm tra tĩnh gói PWA (chỉ cần Python 3, không cần trình duyệt):

    python3 tests/pwa/verify-pwa.py dist/OneLine-1.6-pwa.zip

Gói phải: đủ tệp để trình duyệt coi là "cài được", chạy offline, đặt ở thư mục con nào cũng chạy, không lẫn tệp
thừa và giống hệt mã nguồn trong repo (sửa game xong phải dựng lại:  bash tools/build-pwa.sh).
Mã thoát: 0 = đạt; 1 = có lỗi.
"""
import json
import os
import posixpath
import re
import struct
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PAGES = ['index.html', 'cai-dat.html', 'privacy.html', 'login.html']
CORE = PAGES + ['manifest.webmanifest', 'sw.js', 'firebase-config.js', 'lib/online.js', 'icons/apple-touch-icon.png']
GUIDE = 'HUONG-DAN.txt'
fail = []


def ok(name, cond, detail=''):
    print(('PASS  ' if cond else 'FAIL  ') + name + (('  — ' + detail) if detail else ''))
    if not cond:
        fail.append(name)


def png(buf):
    """(rộng, cao, kiểu màu) của ảnh PNG; None nếu không phải PNG. Kiểu màu 2 = RGB (không có kênh trong suốt)."""
    if buf[:8] != b'\x89PNG\r\n\x1a\n' or buf[12:16] != b'IHDR':
        return None
    w, h, _depth, ctype = struct.unpack('>IIBB', buf[16:26])
    return w, h, ctype


def refs(html):
    """Các địa chỉ mà trang tải (script, ảnh, link) và trỏ tới (thẻ a)."""
    load = re.findall(r'<(?:script|img)\b[^>]*?\ssrc="([^"]*)"', html) + re.findall(r'<link\b[^>]*?\shref="([^"]*)"', html)
    go = re.findall(r'<a\b[^>]*?\shref="([^"]*)"', html)
    return load, go


def kind(url):
    if re.match(r'^(https?:|mailto:|tel:)', url):
        return 'ngoai'
    if url.startswith('//') or url.startswith('/'):
        return 'goc'            # tính từ gốc máy chủ: đặt game ở thư mục con là hỏng
    if url == '' or url.startswith('#') or url.startswith('javascript:') or url.startswith('data:'):
        return 'bo'
    return 'trong'


def main():
    path = sys.argv[1]
    try:
        z = zipfile.ZipFile(path)
        bad = z.testzip()
    except Exception as e:      # noqa: BLE001 — tệp hỏng kiểu gì cũng là lỗi của gói
        ok('P1 Tệp zip đọc được', False, str(e))
        return
    names = z.namelist()
    odd = [n for n in names if n.startswith('/') or '..' in n.split('/') or '\\' in n or not n.isascii() or n.endswith('/')]
    ok('P1 Tệp zip nguyên vẹn; tên tệp chuẩn, các tệp nằm ngay ở gốc gói (giải nén ra là đưa lên máy chủ được)',
       bad is None and not odd and len(names) == len(set(names)) and 'index.html' in names,
       ('hỏng: %s ' % bad if bad else '') + ', '.join(odd[:3]))
    miss = [f for f in CORE + [GUIDE] if f not in names]
    ok('P2 Đủ trang game, trang cài đặt, manifest, service worker, lớp online và tệp hướng dẫn', not miss, 'thiếu: ' + ', '.join(miss) if miss else '%d tệp' % len(names))
    if miss:
        return
    text = {n: z.read(n).decode('utf-8') for n in names if n.endswith(('.html', '.js', '.webmanifest', '.txt'))}

    # ---- phiên bản ----
    src_ver = re.search(r"var VERSION='([^']+)'", open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()).group(1)
    zip_ver = (re.search(r"var VERSION='([^']+)'", text['index.html']) or [None, '?'])[1]
    name_ver = (re.fullmatch(r'OneLine-([0-9.]+)-pwa\.zip', os.path.basename(path)) or [None, '?'])[1]
    ok('P3 Phiên bản %s khớp giữa tên gói, trang game trong gói, tệp hướng dẫn và mã nguồn' % src_ver,
       src_ver == zip_ver == name_ver and ('bản %s' % src_ver) in text[GUIDE], 'tên gói %s, trong gói %s' % (name_ver, zip_ver))

    # ---- manifest: điều kiện để trình duyệt cho cài ----
    try:
        man = json.loads(text['manifest.webmanifest'])
    except ValueError as e:
        ok('P4 Manifest là JSON hợp lệ', False, str(e))
        return
    icons = man.get('icons', [])
    plain = [i for i in icons if 'maskable' not in i.get('purpose', 'any').split()]
    sizes = set(i.get('sizes') for i in plain if i.get('type') == 'image/png')
    start, scope = man.get('start_url', ''), man.get('scope', '')
    ok('P4 Manifest đủ điều kiện cài: tên, start_url, display, icon PNG 192 và 512, có icon maskable',
       bool(man.get('name')) and bool(man.get('short_name')) and bool(start)
       and man.get('display') in ('fullscreen', 'standalone', 'minimal-ui') and {'192x192', '512x512'} <= sizes
       and any('maskable' in i.get('purpose', '').split() for i in icons) and man.get('prefer_related_applications') is not True
       and bool(man.get('background_color')) and bool(man.get('theme_color')),
       '%s / %s, display %s, icon %s' % (man.get('name'), man.get('short_name'), man.get('display'), ' '.join(sorted(s or '?' for s in sizes))))
    bad_icons = []
    for i in icons:
        info = png(z.read(i['src'])) if i.get('src') in names else None
        if not info or '%dx%d' % info[:2] != i.get('sizes') or i.get('type') != 'image/png':
            bad_icons.append(i.get('src', '?'))
        elif 'maskable' in i.get('purpose', '').split() and info[2] != 2:
            bad_icons.append(i['src'] + ' (icon maskable phải kín nền, không có kênh trong suốt)')
    ati = png(z.read('icons/apple-touch-icon.png'))
    ok('P5 Mọi icon khai báo đều có trong gói, đúng kích thước; icon cho iPhone 180x180 kín nền',
       not bad_icons and ati is not None and ati == (180, 180, 2), ', '.join(bad_icons) or '%d icon trong manifest' % len(icons))

    # ---- service worker ----
    sw = text['sw.js']
    m = re.search(r'ASSETS\s*=\s*\[(.*?)\]', sw, re.S)
    assets = re.findall(r"'([^']+)'", m.group(1)) if m else []
    lost = [a for a in assets if not a.startswith('./') or (a[2:] or 'index.html') not in names]
    offline = ['./', './index.html', './firebase-config.js', './lib/online.js', './manifest.webmanifest']
    ok('P6 Service worker: lưu sẵn đủ tệp để chơi offline, tệp nào khai báo cũng có trong gói',
       bool(assets) and not lost and all(a in assets for a in offline) and bool(re.search(r"CACHE\s*=\s*'[^']+'", sw))
       and all(("addEventListener('%s'" % ev) in sw for ev in ('install', 'activate', 'fetch')),
       ('sai: ' + ', '.join(lost)) if lost else '%d tệp lưu sẵn' % len(assets))

    # ---- các trang: tài nguyên có đủ, không gọi ra ngoài, không phụ thuộc vị trí đặt ----
    missing, outside, rooted = [], [], []
    for page in PAGES:
        load, go = refs(text[page])
        base = posixpath.dirname(page)
        for url in load + go:
            k = kind(url)
            if k == 'goc':
                rooted.append('%s: %s' % (page, url))
            elif k == 'ngoai' and url in load:
                outside.append('%s: %s' % (page, url))
            elif k == 'trong':
                target = posixpath.normpath(posixpath.join(base, re.split(r'[?#]', url)[0]))
                if target not in names:
                    missing.append('%s: %s' % (page, url))
    ok('P7 Trang nào cũng tìm thấy đủ tệp nó dùng; không tải gì từ máy chủ khác (chạy offline được)',
       not missing and not outside, '; '.join((missing + outside)[:4]))
    for key, val in (('start_url', start), ('scope', scope)):
        if kind(val) != 'trong' and val not in ('.', './'):
            rooted.append('manifest %s: %s' % (key, val))
    rooted += ['manifest icon: ' + i.get('src', '?') for i in icons if kind(i.get('src', '')) != 'trong']
    inside = posixpath.normpath(start).split('?')[0] in names and scope in ('.', './')
    ok('P8 Mọi đường dẫn đều tương đối (đặt ở thư mục con nào cũng chạy); start_url trỏ tới trang game trong gói',
       not rooted and inside, '; '.join(rooted[:4]) or 'start_url %s, scope %s' % (start, scope))

    # ---- trang cài đặt ----
    page = text['cai-dat.html']
    need = ['rel="manifest" href="manifest.webmanifest"', "addEventListener('beforeinstallprompt'", "addEventListener('appinstalled'",
            '.prompt()', "register('sw.js')", 'id="bInstall"', 'id="sIos"', 'id="sInApp"', 'id="sNoHost"', 'id="sManual"', 'href="index.html"',
            'apple-mobile-web-app-capable', 'rel="apple-touch-icon"']
    lack = [n for n in need if n not in page]
    game = text['index.html']
    lack += ['index.html: ' + n for n in ('rel="manifest" href="manifest.webmanifest"', "register('sw.js')", 'apple-mobile-web-app-capable',
                                          'rel="apple-touch-icon"') if n not in game]
    ok('P9 Trang cài đặt có nút cài (Android / máy tính), hướng dẫn cho iPhone và cho trình duyệt trong app; trang game khai báo manifest',
       not lack, 'thiếu: ' + ', '.join(lack) if lack else '')

    # ---- không thừa, không cũ ----
    expect = set(CORE + [GUIDE] + [i['src'] for i in icons if i.get('src')])
    extra = sorted(set(names) - expect)
    total = sum(i.file_size for i in z.infolist())
    ok('P10 Không lẫn tệp thừa (khoá ký, mã nguồn test, tệp của app Android / iOS); gói gọn nhẹ',
       not extra and total < 2 * 1024 * 1024, ('thừa: ' + ', '.join(extra[:5])) if extra else '%d KB sau khi giải nén' % (total // 1024))
    diff = [n for n in names if n != GUIDE and (not os.path.isfile(os.path.join(ROOT, n)) or z.read(n) != open(os.path.join(ROOT, n), 'rb').read())]
    guide = z.read(GUIDE)
    ok('P11 Nội dung trong gói giống hệt mã nguồn trong repo; tệp hướng dẫn đọc được trên Windows (UTF-8 có BOM)',
       not diff and guide[:3] == b'\xef\xbb\xbf' and 'cai-dat.html' in text[GUIDE],
       ('khác: ' + ', '.join(diff) + ' — dựng lại bằng  bash tools/build-pwa.sh') if diff else '')


main()
if fail:
    print('==> Gói PWA: CÓ LỖI')
    sys.exit(1)
print('==> Gói PWA (kiểm tra tĩnh): tất cả đạt')
