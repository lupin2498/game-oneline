# Đường Kẻ Một Nét (One Line)

Game HTML5 canvas: vẽ **một đường liền** qua mê cung đang cuộn. Hai cách điều khiển:
giữ **vòng sáng** rồi kéo trực tiếp, hoặc giữ **nút tròn** ở đáy màn hình rồi rê núm —
nhân vật di chuyển đúng bằng quãng và tốc độ ngón tay di (1:1). **Nhấc tay hoặc chạm tường là thua.**
Hành lang hẹp dần (±54px → ±12px), thỉnh thoảng có cửa thắt, tốc độ cuộn tăng dần (130 → 440 px/s).

| Bản | Cài thế nào |
|---|---|
| **Android** | Tải [`dist/OneLine-1.6.apk`](dist/) → mở file → cho phép "Cài ứng dụng không rõ nguồn gốc". Android 7.0 trở lên |
| **iPhone / iPad** | [`dist/OneLine-1.6-unsigned.ipa`](dist/) cài bằng Sideloadly / AltStore (xem mục iOS), hoặc cài bản web (dòng dưới) — cách dễ nhất trên iPhone |
| **Bản web cài được (PWA)** — mọi máy | Đưa gói [`dist/OneLine-1.6-pwa.zip`](dist/) lên mạng (xem mục PWA), mở trang `cai-dat.html` ở đó rồi bấm **Cài đặt**; trên iPhone: Chia sẻ → **Thêm vào Màn hình chính** |
| **Máy tính / trình duyệt** | Mở `index.html` để chơi ngay, không cần cài |

## Nội dung repo

```
index.html              game (một file, chạy offline)
manifest.webmanifest    PWA: cài lên màn hình chính, chạy fullscreen
sw.js                   service worker: chạy offline, tự cập nhật
cai-dat.html            trang cài đặt của bản PWA (nút Cài đặt, hướng dẫn theo từng loại máy)
icons/                  bộ icon 48 → 1024 px
firebase-config.js      cấu hình Firebase (để null = chơi offline, không đăng nhập)
lib/online.js           đăng nhập Google/Facebook + bảng xếp hạng (build từ src/online.js)
login.html              trang cầu nối đăng nhập cho app Android/iOS
privacy.html            chính sách quyền riêng tư + cách xoá dữ liệu
firestore.rules         luật bảo vệ bảng xếp hạng
dist/                   bộ cài: APK đã ký + IPA chưa ký + gói PWA (zip)
android/                nguồn app Android (WebView) + build.sh
ios/                    nguồn app iOS (WKWebView) + XcodeGen + build-ipa.sh
tools/                  build-online.sh (lớp online), build-pwa.sh (gói PWA)
tests/                  bộ test tự động (web, online, PWA, Android, iOS) + cấu hình giả cho test đăng nhập
extras/pour/            game phụ "Rót Nước" (Pour), một file HTML, mở là chơi
.github/workflows/ci.yml  CI: test web, gói PWA, build APK, chạy trên máy ảo Android + iOS Simulator, build IPA
```

## Android

APK có sẵn ở `dist/`. Thông số: `vn.lupin.oneline`, minSdk 24 (Android 7.0+), targetSdk 35,
ký theo APK Signature Scheme v2, căn chỉnh zip 4 byte, chỉ xin quyền Internet (cho đăng nhập + bảng xếp hạng).

Build lại — **không cần Android Studio hay Android SDK**, chỉ cần JDK 11+, curl, zip:

```bash
bash android/build.sh                          # -> dist/OneLine-1.6.apk
bash tests/android/verify-apk.sh dist/*.apk    # kiểm tra tĩnh: manifest, nội dung, căn chỉnh, chữ ký
```

Script tự tải công cụ về `android/.tools/` (`aapt2` từ npm `aaptjs3`; `android.jar`, `dx`, `ecj`, `apksig`
từ Maven Central hoặc máy chủ dự phòng) và chỉ dùng khi **khớp mã băm SHA-256** ghi sẵn trong script.

### Khoá ký — quan trọng

Android chỉ cho cài đè khi bản mới ký **cùng khoá** với bản đang cài. Khoá nằm ở
`android/.keystore/one-line.p12` (mật khẩu mặc định `onelinegame`), **không** đưa lên git vì repo công khai.

- Lần đầu chạy `build.sh` mà chưa có file này thì script tự sinh khoá mới → APK đó không cài đè lên bản
  ký bằng khoá khác (phải gỡ bản cũ trước).
- Hãy cất file `.p12` ở nơi an toàn. Khi build trên máy khác, chép nó vào đúng đường dẫn trên.
- Để CI luôn ký cùng khoá: vào *Settings → Secrets and variables → Actions* của repo, thêm secret
  `ONELINE_KEYSTORE_B64` (kết quả lệnh `base64 -w0 one-line.p12`) và `ONELINE_KEYSTORE_PASS`.

## iOS

Apple bắt buộc mọi app phải được ký bằng tài khoản Apple, nên **không tồn tại file cài iOS "mở là cài"**
như APK. Repo cung cấp file **IPA chưa ký** (`dist/OneLine-1.6-unsigned.ipa`, do CI build trên macOS và đã chạy
UI test trên iOS Simulator). Ba cách đưa lên máy:

1. **Sideloadly hoặc AltStore (không cần máy Mac):** cài công cụ trên máy tính Windows/Mac, cắm iPhone,
   kéo file IPA vào, đăng nhập Apple ID của bạn — công cụ sẽ ký rồi cài. Apple ID miễn phí: app hết hạn sau
   7 ngày (cài lại là được); tài khoản Apple Developer (99 USD/năm): 1 năm.
2. **Có máy Mac + Xcode:** cài [XcodeGen](https://github.com/yonaskolb/XcodeGen) (`brew install xcodegen`) rồi:
   ```bash
   bash ios/prepare.sh
   cd ios && xcodegen generate && open OneLine.xcodeproj    # chọn Team → Run lên máy thật
   bash ios/build-ipa.sh                                    # hoặc build lại file IPA chưa ký
   bash tests/ios/run-ui-tests.sh                           # UI test trên Simulator
   ```
3. **PWA (không cần máy tính, không cần ký):** mở trang cài đặt của bản web bằng Safari → Chia sẻ →
   *Thêm vào Màn hình chính*. Chạy toàn màn hình, offline, có icon riêng, tự cập nhật. Xem mục PWA ngay dưới.

## PWA (bản web cài được)

PWA **không cài bằng cách mở một tệp**: game phải nằm trên một địa chỉ web có HTTPS, người chơi mở địa chỉ đó rồi
cài lên máy. `dist/OneLine-1.6-pwa.zip` là toàn bộ trang web của game, giải nén ra là đưa lên máy chủ được
(đặt ở thư mục con cũng chạy). Trong gói có `HUONG-DAN.txt`.

**Đưa lên mạng** — chọn một:

- **GitHub Pages của chính repo này (CI làm hộ):** vào *Settings → Pages → Source* chọn **GitHub Actions** (làm một
  lần). Từ đó mỗi lần nhánh `main` qua được test, CI tự đưa gói lên; link cài là
  `https://<tên-tài-khoản>.github.io/<tên-repo>/cai-dat.html` (hiện trong phần tóm tắt của lượt CI). Chưa bật thì
  CI chỉ ghi một dòng nhắc, không báo lỗi.
- **Firebase Hosting:** `npx -y firebase-tools deploy --only hosting` (mục đăng nhập bên dưới) — cùng nội dung.
  Nếu dùng đăng nhập Google / Facebook thì nên đặt ở đây: bản PWA đã cài đăng nhập bằng cách chuyển hướng, và nhiều
  trình duyệt chỉ cho kiểu này chạy khi trang nằm cùng tên miền với Firebase.
- **Nơi khác** (Netlify, Cloudflare Pages, máy chủ riêng…): giải nén gói rồi tải toàn bộ lên, giữ nguyên thư mục.

**Cài lên máy:** mở `<địa chỉ>/cai-dat.html` trên máy cần cài. Trang tự nhận loại máy:

| Máy | Cách cài |
|---|---|
| Android (Chrome, Edge, Samsung Internet) | bấm **Cài đặt** |
| iPhone / iPad | Chia sẻ → **Thêm vào Màn hình chính** |
| Máy tính (Chrome, Edge) | bấm **Cài đặt**; Safari trên Mac: Tệp → Thêm vào Dock |
| Mở từ Facebook, Zalo, Messenger… | trang nhắc mở bằng Safari / Chrome (trình duyệt trong app không cài được) |

Cài xong game mở như một ứng dụng, chạy toàn màn hình, chơi được khi không có mạng; đưa bản mới lên mạng thì máy
đã cài tự nhận sau một hai lần mở game, không phải cài lại.

Dựng lại gói và kiểm tra (chỉ cần python3; test cài thật cần thêm `npm install` + Chromium của Playwright):

```bash
bash tools/build-pwa.sh                                   # -> dist/OneLine-1.6-pwa.zip
python3 tests/pwa/verify-pwa.py dist/OneLine-1.6-pwa.zip  # kiểm tra tĩnh: manifest, icon, service worker, đường dẫn
npm run test:pwa                                          # Chromium: đánh giá "cài được", cài thật, chơi lúc mất mạng, gỡ
```

Thử trên máy tính mà chưa cần đưa lên mạng: giải nén gói, trong thư mục đó chạy `python3 -m http.server 8080` rồi mở
`http://localhost:8080/cai-dat.html` bằng Chrome hoặc Edge (điện thoại thì bắt buộc phải có HTTPS).

## Đăng nhập Google / Facebook + bảng xếp hạng

Dùng **Firebase** (Authentication + Firestore + Hosting, gói miễn phí là đủ). Khi `firebase-config.js`
để `null`, game vẫn chơi bình thường: ẩn nút đăng nhập, bảng xếp hạng chỉ hiện kỷ lục trên máy.

### Cài đặt (làm 1 lần)

1. Tạo dự án tại <https://console.firebase.google.com> → **Add app → Web** → chép khối `firebaseConfig`
   vào `firebase-config.js` (thay dòng `window.FIREBASE_CONFIG = null;`).
2. **Authentication → Sign-in method**: bật **Google**.
3. **Facebook**: tạo app tại <https://developers.facebook.com> (loại *Consumer*), thêm sản phẩm *Facebook Login*.
   - Chép **App ID** và **App Secret** vào Firebase → Authentication → Facebook.
   - Chép *OAuth redirect URI* Firebase hiện ra (`https://<project>.firebaseapp.com/__/auth/handler`)
     vào Facebook Login → Settings → **Valid OAuth Redirect URIs**.
   - App settings → Basic: **Privacy Policy URL** và **User data deletion** =
     `https://<project>.web.app/privacy.html`, rồi chuyển app sang **Live**.
4. **Firestore Database → Create database** (production mode).
5. Đưa web + luật bảo mật lên Firebase:
   ```bash
   npx -y firebase-tools login
   npx -y firebase-tools use <project-id>          # sửa luôn .firebaserc
   npx -y firebase-tools deploy --only hosting,firestore
   ```
   Game chạy ở `https://<project>.web.app`; trang `login.html` ở đó là cầu nối đăng nhập cho app.
6. Build lại app để nhúng cấu hình mới: `bash android/build.sh` (Android), `bash ios/build-ipa.sh` (iOS, cần máy Mac).
   Không có máy Mac: đẩy thay đổi lên GitHub, CI sẽ build cả hai — vào tab **Actions** → lượt chạy mới nhất →
   **Artifacts**: `ios` (file IPA chưa ký) và `OneLine-apk` (APK; muốn APK này cài đè được lên bản cũ thì thêm
   secret khoá ký như mục *Khoá ký*).

### Cách hoạt động

- **Web / PWA:** đăng nhập bằng cửa sổ popup của Google/Facebook (PWA đã cài dùng chuyển hướng).
- **App Android/iOS:** Google và Facebook chặn đăng nhập bên trong WebView, nên app mở
  `https://<project>.firebaseapp.com/login.html` bằng trình duyệt hệ thống (iOS: `ASWebAuthenticationSession`),
  đăng nhập xong trả về app qua `vn.lupin.oneline://auth` kèm mã `state` ngẫu nhiên dùng một lần để chống giả mạo.
- **Bảng xếp hạng:** mỗi người 1 dòng `scores/{uid}` (tên, ảnh, kỷ lục). `firestore.rules` chỉ cho chủ
  tài khoản ghi, chỉ được **nâng** kỷ lục, tối đa 50 000 m, 3 giây/lần, đúng nhà cung cấp đã đăng nhập.
- **Xoá dữ liệu:** trong game, Bảng xếp hạng → *Xoá dữ liệu của tôi* (bấm 2 lần) xoá điểm rồi xoá luôn tài khoản
  đăng nhập trên Firebase. Nếu Firebase đòi đăng nhập lại (phiên quá cũ), game báo rõ và hướng dẫn.
- **Cập nhật:** service worker trả bản đã lưu ngay và tải bản mới ngầm, nên sửa file nào (kể cả
  `firebase-config.js`) rồi deploy thì người chơi nhận được ở lần mở kế tiếp.
- Giới hạn: điểm do máy người chơi gửi lên; luật chặn dữ liệu sai dạng và spam, nhưng người cố tình gọi API
  vẫn có thể gửi điểm giả trong giới hạn. Muốn chống gian lận triệt để cần kiểm tra phía máy chủ (Cloud Functions).

### Sửa lớp online

```bash
npm install
bash tools/build-online.sh       # src/online.js -> lib/online.js (CI kiểm tra hai file phải khớp)
npm run emulators                # chạy thử với Firebase Emulator, không cần dự án thật
```

## Test

```bash
npm install && npx playwright install chromium
npm test                 # web: logic game, cảm ứng thật (đa chạm, giữ lâu), bố cục, biên, fuzz, PWA, trang cài đặt, Rót Nước
npm run test:pwa         # gói PWA đặt ở thư mục con: Chromium đánh giá "cài được", cài thật, chơi lúc mất mạng, gỡ
npm run test:online      # Firebase Emulator: luật Firestore, đăng nhập, bảng xếp hạng, xoá dữ liệu (cần Java 21)
node tests/web/soak.js 10        # độ bền: bot chơi liên tục 10 phút, theo dõi bộ nhớ
python3 tests/ios/verify-ipa.py dist/OneLine-1.6-unsigned.ipa   # kiểm tra tĩnh IPA (chạy được trên mọi hệ điều hành)
python3 tests/pwa/verify-pwa.py dist/OneLine-1.6-pwa.zip        # kiểm tra tĩnh gói PWA
bash tests/android/smoke.sh dist/OneLine-1.6.apk   # trên máy ảo / điện thoại Android đang nối adb
bash tests/ios/run-ui-tests.sh                     # trên macOS: UI test trong iOS Simulator
```

Cầu nối đăng nhập của app (app ↔ trình duyệt hệ thống) được thử bằng một bản build riêng dùng cấu hình Firebase
**giả** `tests/fixtures/firebase-config.login-test.js` — bản này chỉ để test, không bao giờ nằm trong `dist/`:

```bash
ONELINE_CONFIG_JS=tests/fixtures/firebase-config.login-test.js DIST=out/logintest bash android/build.sh
bash tests/android/login.sh out/logintest/OneLine-1.6.apk    # Android; trên iOS, run-ui-tests.sh tự chạy lượt 2
```

CI (`.github/workflows/ci.yml`) chạy tất cả mỗi lần push: test web + online trên Chromium, chạy lại phần test web
trên Firefox và WebKit (nhân của Safari), **đóng gói PWA rồi cài thật trên Chromium**, build APK và kiểm tra tĩnh, **cài và chơi thử APK bằng thao tác cảm ứng
thật trên máy ảo Android 7 / 11 / 15 / 16**, biên dịch app iOS, **UI test giữ / kéo thật trên iOS Simulator**
(iPhone và iPad), thử cầu nối đăng nhập trên cả hai nền tảng và build IPA chưa ký.

`smoke.sh` còn so ảnh chụp màn hình để chắc sân chơi thật sự hiện ra. Riêng **máy ảo** Android chạy WebView cũ (bản
52–66, tức ảnh Android 7–9 chưa cập nhật) không đưa được canvas tăng tốc GPU của bất kỳ trang web nào lên màn hình
nên sân chơi trống trong ảnh chụp; script nhận ra trường hợp này và chỉ ghi nhận (game vẫn tự xác nhận đã vẽ qua dòng
`[oneline] canvas ok`). Trên điện thoại thật, ảnh chụp trống luôn bị tính là lỗi.

Game ghi các mốc `[oneline] ...` ra console (khởi động, từng lượt chơi, trạng thái đăng nhập `auth user=… busy=… err=…`;
không ghi tên, mã tài khoản hay token) — xem bằng `adb logcat | grep oneline` hoặc Web Inspector để chẩn đoán trên máy thật.
App Android còn ghi `oneline: page <tên tệp>` mỗi khi nạp xong một trang của app (`index.html`, `privacy.html`).

## Game phụ: Rót Nước (Pour)

`extras/pour/index.html` — giữ ngón tay (hoặc chuột / Space) để rót nước, thả ra đúng vạch vàng; tràn hoặc
thiếu là thua. Mỗi lượt cốc một dáng khác (loe, thu miệng, thắt eo, phình bụng, gợn sóng, nghiêng) nên nước
dâng không đều, vạch hẹp dần theo màn. Không dính tới app Android/iOS hay Firebase.
