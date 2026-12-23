#!/usr/bin/env bash
# Đóng gói bản web thành "bộ cài PWA": một tệp zip chứa đúng những tệp cần đưa lên một máy chủ web tĩnh có HTTPS
# (GitHub Pages, Firebase Hosting, Netlify…). PWA không cài bằng cách mở tệp: người chơi mở trang cai-dat.html
# trên địa chỉ đó rồi cài game lên máy (xem HUONG-DAN.txt trong gói).
#
#   bash tools/build-pwa.sh                    -> dist/OneLine-<bản>-pwa.zip
#   OUT=<thư mục> bash tools/build-pwa.sh      -> ghi tệp zip vào thư mục khác
#   SITE=<thư mục> bash tools/build-pwa.sh     -> kèm một bản đã giải nén (để đưa thẳng lên máy chủ / chạy test)
#
# Chỉ cần python3. Gói dựng lại giống hệt nhau từ cùng mã nguồn (thứ tự tệp và ngày giờ trong zip cố định).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="${OUT:-$ROOT/dist}"
mkdir -p "$OUT"
OUT="$OUT" SITE="${SITE:-}" python3 - "$ROOT" <<'PY'
import json, os, re, shutil, sys, zipfile

root = sys.argv[1]
out, site = os.environ['OUT'], os.environ.get('SITE') or ''

def read(rel, mode='rb'):
    with open(os.path.join(root, rel), mode, **({} if 'b' in mode else {'encoding': 'utf-8'})) as f:
        return f.read()

m = re.search(r"var VERSION='([0-9][0-9.]*)'", read('index.html', 'r'))
if not m:
    sys.exit("Không đọc được phiên bản (var VERSION='…') trong index.html")
ver = m.group(1)

# Trang và mã chạy của bản web
files = ['index.html', 'cai-dat.html', 'privacy.html', 'login.html', 'manifest.webmanifest', 'sw.js',
         'firebase-config.js', 'lib/online.js', 'icons/apple-touch-icon.png']
# Icon: đúng những tệp manifest khai báo (icon còn lại trong icons/ là của app Android / iOS)
for icon in json.loads(read('manifest.webmanifest', 'r'))['icons']:
    if icon['src'] not in files:
        files.append(icon['src'])
# index.html còn dùng icon-192 làm favicon: đã nằm trong manifest; kiểm cho chắc
for rel in re.findall(r'<link rel="(?:icon|apple-touch-icon)" href="([^"]+)"', read('index.html', 'r')):
    if rel not in files:
        files.append(rel)
missing = [f for f in files if not os.path.isfile(os.path.join(root, f))]
if missing:
    sys.exit('Thiếu tệp: ' + ', '.join(missing))

guide = '''ĐƯỜNG KẺ MỘT NÉT — bản web cài được (PWA), bản %s

Thư mục này là toàn bộ trang web của game. PWA không cài bằng cách mở tệp: game phải nằm trên một địa chỉ
web có HTTPS, rồi người chơi mở địa chỉ đó để cài lên máy.

1. ĐƯA LÊN MẠNG (chọn một cách)
   - GitHub Pages, Netlify, Cloudflare Pages, máy chủ riêng…: tải toàn bộ tệp trong thư mục này lên, giữ nguyên
     cấu trúc thư mục. Đặt trong thư mục con cũng được (mọi đường dẫn trong game đều là đường dẫn tương đối).
   - Firebase Hosting: dùng thư mục này làm thư mục "public" rồi chạy  firebase deploy --only hosting
   Bắt buộc phải có HTTPS (các dịch vụ trên đều có sẵn).

2. CÀI LÊN MÁY
   Mở  <địa chỉ của bạn>/cai-dat.html  trên máy cần cài rồi làm theo hướng dẫn trên trang:
   - Android (Chrome, Edge, Samsung Internet): bấm nút "Cài đặt".
   - iPhone / iPad: nút Chia sẻ -> "Thêm vào Màn hình chính".
   - Máy tính (Chrome, Edge): bấm nút "Cài đặt".
   Cài xong, game mở như một ứng dụng, chạy toàn màn hình và chơi được cả khi không có mạng.

3. THỬ TRÊN MÁY TÍNH MÀ CHƯA CẦN ĐƯA LÊN MẠNG
   Mở cửa sổ dòng lệnh tại thư mục này, chạy:   python3 -m http.server 8080
   rồi mở  http://localhost:8080/cai-dat.html  bằng Chrome hoặc Edge (trình duyệt coi localhost là an toàn nên
   cài được). Điện thoại không cài theo cách này được vì cần HTTPS.

4. CẬP NHẬT
   Tải bản mới lên đè bản cũ. Máy đã cài tự nhận bản mới sau một hai lần mở game lúc có mạng, không phải cài lại.

Đăng nhập Google / Facebook và bảng xếp hạng chỉ chạy khi đã điền cấu hình Firebase vào firebase-config.js
(để nguyên thì game chơi offline, lưu kỷ lục trên máy). Trang login.html chỉ dùng cho app Android / iOS.
''' % ver

name = 'OneLine-%s-pwa.zip' % ver
dest = os.path.join(out, name)
STAMP = (2026, 1, 1, 0, 0, 0)          # ngày giờ cố định: cùng mã nguồn thì ra cùng một tệp
entries = [(f, read(f)) for f in sorted(files)]
# Tệp hướng dẫn: UTF-8 có BOM + xuống dòng kiểu Windows để Notepad đời cũ vẫn hiện đúng tiếng Việt
entries.append(('HUONG-DAN.txt', b'\xef\xbb\xbf' + guide.replace('\n', '\r\n').encode('utf-8')))
tmp = dest + '.tmp'
with zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for rel, data in entries:
        info = zipfile.ZipInfo(rel, STAMP)
        info.compress_type = zipfile.ZIP_DEFLATED
        info.external_attr = 0o644 << 16
        info.create_system = 3
        z.writestr(info, data)
os.replace(tmp, dest)
# Bản cũ của gói (khác phiên bản) nằm cùng chỗ thì bỏ, để dist/ không lẫn hai bản
for old in os.listdir(out):
    if re.fullmatch(r'OneLine-[0-9.]+-pwa\.zip', old) and old != name:
        os.remove(os.path.join(out, old))

if site:
    shutil.rmtree(site, ignore_errors=True)
    with zipfile.ZipFile(dest) as z:
        z.extractall(site)
size = os.path.getsize(dest)
print('==> %s  (%d tệp, %d KB)%s' % (os.path.relpath(dest, os.getcwd()), len(entries), (size + 1023) // 1024,
                                       ('\n==> Bản đã giải nén: ' + site) if site else ''))
PY
