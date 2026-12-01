#!/bin/sh
# sbs.sh src.png local.png out.png [width-per-side]  -> side-by-side (source left, local right)
w=${4:-700}
ffmpeg -v error -y -i "$1" -i "$2" -filter_complex "[0]scale=$w:-1[a];[1]scale=$w:-1[b];[a][b]vstack=inputs=1[a2];[a]pad=iw:max(ih\,1):0:0[x];[b]pad=iw:ih:0:0[y];[x][y]hstack=inputs=2:shortest=0" "$3" 2>/dev/null || \
ffmpeg -v error -y -i "$1" -i "$2" -filter_complex "[0]scale=$w:-1,pad=$w:ih:0:0[a];[1]scale=$w:-1[b];[a][b]xstack=inputs=2:layout=0_0|w0_0:fill=black" "$3"
echo "$3"
