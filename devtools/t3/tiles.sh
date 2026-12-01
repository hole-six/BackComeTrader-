#!/bin/sh
# usage: tiles.sh file.png [tileHeight]  -> writes file.tN.png into scratch dir t3/tiles
f="$1"; th="${2:-1800}"; out=/c/Users/AnhDuong/Downloads/BackCom/devtools/t3/tiles; mkdir -p $out
b=$(basename "$f" .png)
h=$(ffprobe -v error -select_streams v:0 -show_entries stream=height -of csv=p=0 "$f")
w=$(ffprobe -v error -select_streams v:0 -show_entries stream=width -of csv=p=0 "$f")
i=0; y=0
while [ $y -lt $h ]; do ch=$th; [ $((y+th)) -gt $h ] && ch=$((h-y)); ffmpeg -v error -y -i "$f" -vf "crop=$w:$ch:0:$y" "$out/$b.t$i.png"; echo "$out/$b.t$i.png"; i=$((i+1)); y=$((y+th)); done
