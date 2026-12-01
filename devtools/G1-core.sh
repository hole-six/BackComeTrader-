#!/usr/bin/env bash
# core factual sections of a backcom broker/exchange page: drop video, calculator, reviews, in-depth guide
bash "$(dirname "$0")/G1-body.sh" "$1" | awk '
/^(IN-DEPTH GUIDE|HƯỚNG DẪN CHUYÊN SÂU)/{exit}
/(Video Guide|Video Hướng Dẫn)$/{skip=1}
/(Rebate Rate Table|Bảng Tỷ Lệ Hoàn Phí)/{skip=0}
/(Rebate Calculator|Tính Tiền Hoàn Phí|Tính Hoàn Phí)/{skip=1}
/^(Is .* Safe\?|.* Có Uy Tín Không\?)$/{skip=0}
/^(Ratings & Reviews|Đánh Giá & Chấm Điểm)$/{skip=1}
/(Rebate Payout Terms|Điều Kiện)/{skip=0}
!skip' | grep -v '^★$'
