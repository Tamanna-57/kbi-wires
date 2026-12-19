#!/usr/bin/env bash
# Makes the intro film from a source video: graded to the site's palette, 1.5x speed, no sound.
#   tools/intro-video/make.sh path/to/source.mp4
# Needs python3 with numpy, and ffmpeg. Writes public/video/.
set -euo pipefail
src="$1"
here="$(cd "$(dirname "$0")" && pwd)"
out="$here/../../public/video"
lut="$(mktemp --suffix .cube)"
python3 "$here/grade.py" "$lut"

# graded first, at the source size; then sped up, every frame kept (24 fps x 1.5 = 36 fps), and enlarged
grade="lut3d=$lut:interp=tetrahedral,setpts=PTS/1.5"
x264=(-an -r 36 -c:v libx264 -preset veryslow -profile:v high -pix_fmt yuv420p -tune film -movflags +faststart)

ffmpeg -v error -y -i "$src" -vf "$grade,scale=1280:724:flags=lanczos,unsharp=5:5:0.45:3:3:0" -crf 24 "${x264[@]}" "$out/intro-1280.mp4"
ffmpeg -v error -y -i "$src" -vf "$grade,scale=960:544:flags=lanczos,unsharp=5:5:0.35:3:3:0" -crf 26 "${x264[@]}" "$out/intro-960.mp4"
ffmpeg -v error -y -i "$out/intro-1280.mp4" -frames:v 1 -q:v 4 "$out/intro-poster.jpg"
rm -f "$lut"
ls -la "$out"
