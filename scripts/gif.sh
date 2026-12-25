#!/bin/sh
# Turn the frames from scripts/film.mjs into assets/readme/oil-office-demo.gif.
# Every shot gets its own palette, so four themes do not have to share 256 colours.
# Needs ffmpeg, and gifsicle to join the shots (GIFSICLE=/path/to/gifsicle).
set -e
IN=${OUT:-/tmp/oil-office-film}
GIFSICLE=${GIFSICLE:-gifsicle}
DEST=assets/readme/oil-office-demo
rm -f "$IN"/part-*.gif

# part <order> <shot> <first frame> <frames> <fps>
part() {
  ffmpeg -loglevel error -y -framerate 15 -start_number "$3" -i "$IN/$2/%04d.png" -frames:v "$(($4 * $5 / 15))" \
    -vf "fps=$5,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=200:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle" \
    "$IN/part-$1.gif"
}
# Themes change slowly, so 10 frames a second will do. Whips will not wait.
part 1 house 1 24 10 &
part 2 house 26 25 10 &
part 3 house 54 25 10 &
part 4 house 83 29 10 &
part 5 stairs 1 24 15 &
part 6 coffee 1 30 15 &
part 7 whip 1 27 15 &
part 8 outfit 1 45 15 &
wait
"$GIFSICLE" -O3 --lossy=80 --loopcount=0 "$IN"/part-*.gif -o "$DEST.gif" 2>/dev/null
# The first frame, for anyone who prefers reduced motion.
ffmpeg -loglevel error -y -i "$IN/house/0001.png" -vf "scale=1440:-1:flags=lanczos" -quality 84 "$DEST.webp"
ls -l "$DEST".*
