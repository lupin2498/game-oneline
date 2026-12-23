#!/usr/bin/env python3
"""Bài "giữ yên 2 giây" của smoke.sh: lượt chơi kết thúc LÚC NÀO so với lúc ngón tay nhấc lên (theo đồng hồ logcat của máy)?

    holdcheck.py <logcat.txt>            -> in "<sớm> <trễ>" (ms; "?" nếu thiếu mốc)
    holdcheck.py <logcat.txt> --why      -> in các dòng logcat đáng ngờ trong lúc giữ (đổi tiêu điểm cửa sổ, huỷ chạm…)

smoke.sh ghi mốc "oneline-test: hold-start" ngay trước và "oneline-test: hold-end" ngay sau lệnh giữ ngón; game ghi
"[oneline] run mode=…" lúc nhận cú chạm và "[oneline] over reason=…" lúc lượt chơi kết thúc.
  sớm = hold-end − over : lượt kết thúc trước mốc nhấc ngón bao lâu. Xấp xỉ 0 (cộng thời gian lệnh "input" thoát) nghĩa là lượt
        kết thúc đúng lúc nhấc ngón; cỡ (thời gian giữ − ngưỡng giữ-lâu) nghĩa là cú chạm bị hệ thống cắt ngang giữa chừng.
  trễ = run − hold-start: game bắt đầu đếm sau mốc bắt đầu bao lâu (gồm cả thời gian lệnh "input" khởi động).
Thời gian game tự đếm (t=… trong dòng "over") ngắn mà "sớm" nhỏ thì chỉ là máy giao sự kiện chạm cho trang trễ, không phải bị cắt.
"""
import re
import sys

STAMP = re.compile(r'^(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d)\.(\d{3})')


def ms(line):
    m = STAMP.match(line)
    if not m:
        return None
    _mo, d, h, mi, s, frac = (int(x) for x in m.groups())
    return (((d * 24 + h) * 60 + mi) * 60 + s) * 1000 + frac


def main():
    lines = open(sys.argv[1], encoding='utf-8', errors='replace').read().splitlines()
    start = max((i for i, l in enumerate(lines) if 'oneline-test: hold-start' in l), default=None)
    if start is None:
        print('? ?')
        return
    end = next((i for i in range(start, len(lines)) if 'oneline-test: hold-end' in lines[i]), None)
    run = next((i for i in range(start, len(lines)) if '"[oneline] run mode=' in lines[i]), None)
    over = next((i for i in range(start, len(lines)) if '"[oneline] over reason=' in lines[i]), None)
    if len(sys.argv) > 2 and sys.argv[2] == '--why':
        stop = end if end is not None else min(len(lines), start + 4000)
        hit = [l for l in lines[start:stop + 1]
               if re.search(r'oneline-test|\[oneline\]|[Ff]ocus|ACTION_CANCEL|[Cc]ancel(l?ing|l?ed)? (touch|motion|event|pointer)|InputDispatcher|Window(Manager)?: .*(vn\.lupin\.oneline|[Ff]ocus)|ImmersiveModeConfirmation|ANR', l)]
        print('\n'.join(l[:220] for l in hit[:40]))
        return
    t = {k: (ms(lines[i]) if i is not None else None) for k, i in (('start', start), ('end', end), ('run', run), ('over', over))}
    early = t['end'] - t['over'] if t['end'] is not None and t['over'] is not None else None
    late = t['run'] - t['start'] if t['run'] is not None and t['start'] is not None else None
    # logcat không ghi năm: lệch cả giờ là do sang tháng / đồng hồ máy bị chỉnh -> coi như không đo được
    early = None if early is not None and abs(early) > 3600000 else early
    late = None if late is not None and abs(late) > 3600000 else late
    print('%s %s' % ('?' if early is None else early, '?' if late is None else late))


main()
