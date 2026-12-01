#!/usr/bin/env bash
# print main body of a saved backcom page (drop header/footer boilerplate)
awk '/^(Log In|Đăng Nhập)$/{f=1;next} /^(Backcom.io is a trading rebate platform|Backcom.io là nền tảng hoàn phí)/{f=0} f' "$1" | grep -v '^\s*$'
