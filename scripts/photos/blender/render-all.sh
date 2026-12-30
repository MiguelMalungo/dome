#!/bin/sh
# Renders the 15 master photos into a folder. Photos already there are skipped, so it can be stopped and
# picked up again; delete one to have it made afresh. Slow: leave it running.
#
#   uv venv --python 3.13 .venv-blender && uv pip install --python .venv-blender bpy==5.2.6
#   PYTHON=.venv-blender/bin/python sh scripts/photos/blender/render-all.sh renders
#   node scripts/photos/plates.mjs renders          (crops, grades and exports them into src/assets/plates/)
#
# Blender uses the Mac's graphics chip (Metal). On another machine change reset() in scene.py.
set -e
out=${1:?Usage: sh scripts/photos/blender/render-all.sh <folder>}
here=$(cd "$(dirname "$0")" && pwd)
python=${PYTHON:-python3}
mkdir -p "$out"
node "$here/export-pieces.mjs" "$out/pieces.json"

shot() {
  name=$1
  shift
  [ -f "$out/$name.png" ] && return 0
  echo "$name"
  "$python" "$here/render.py" "$@" --pieces "$out/pieces.json" --out "$out/$name.part.png" >"$out/$name.log" 2>&1
  mv "$out/$name.part.png" "$out/$name.png"
  rm "$out/$name.log"
}

# The hero: bare structure, clad, at dusk, and the meadow with only the dome's shadow ("ghost").
shot hero-frame       frame --light day   --res 2400 --samples 80
shot hero-osb         osb   --light day   --res 2400 --samples 72
shot hero-osb-night   osb   --light night --res 2400 --samples 96
shot hero-frame-ghost frame --light day   --res 2400 --samples 64 --ghost

# The covers: closer, one photo per skin, day and night. "panes" is the dome glazed all over, for the windows.
cover() {
  name=$1
  shift
  shot "$name" "$@" --res 3000 --samples 56 --crop 0.36,0.26,1.0,0.76
}
cover cover-frame frame --light day
for light in day night; do
  suffix=$([ $light = night ] && echo -night || true)
  cover "cover-osb$suffix"    osb    --light $light --solid
  cover "cover-panes$suffix"  panes  --light $light
  cover "cover-cork$suffix"   cork   --light $light --solid
  cover "cover-fabric$suffix" fabric --light $light
  cover "cover-glass$suffix"  glass  --light $light
done
echo "Done: $(ls "$out"/*.png | wc -l | tr -d ' ') photos in $out"
