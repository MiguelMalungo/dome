#!/bin/sh
# Renders the 20 master photos into a folder. Photos already there are skipped, so it can be stopped and
# picked up again; delete one to have it made afresh. Slow: leave it running.
#
# With the Blender app (blender.org, 5.2 or newer):
#   BLENDER=/Applications/Blender.app/Contents/MacOS/Blender sh scripts/photos/blender/render-all.sh renders
# or with Blender as a Python package:
#   uv venv --python 3.13 .venv-blender && uv pip install --python .venv-blender bpy==5.2.6
#   PYTHON=.venv-blender/bin/python sh scripts/photos/blender/render-all.sh renders
# Then crop, grade and export them into src/assets/plates/:
#   node scripts/photos/plates.mjs renders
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
  set -- "$@" --pieces "$out/pieces.json" --out "$out/$name.part.png"
  if [ -n "$BLENDER" ]; then
    "$BLENDER" -b --factory-startup -P "$here/render.py" -- "$@" >"$out/$name.log" 2>&1
  else
    "$python" "$here/render.py" "$@" >"$out/$name.log" 2>&1
  fi
  mv "$out/$name.part.png" "$out/$name.png"
  rm "$out/$name.log"
}

# The hero: bare structure, clad, at dusk, and the meadow with only the dome's shadow ("ghost").
shot hero-frame       frame --light day   --res 2400 --samples 80
shot hero-osb         osb   --light day   --res 2400 --samples 72
shot hero-osb-night   osb   --light night --res 2400 --samples 96
shot hero-frame-ghost frame --light day   --res 2400 --samples 64 --ghost
# Its last moments: the front wall with every panel on, and the porch by itself (DOOR in plates.mjs has the same crop).
shot hero-osb-shut    osb   --light day   --res 2400 --samples 72 --no-porch --crop 0.585,0.385,0.855,0.63
shot hero-porch       porch --light day   --res 2400 --samples 72 --crop 0.585,0.385,0.855,0.63
# The room, the room seen from outside at dusk, and six triangles meeting at one point.
shot inside           inside  --res 2600 --aspect 1.8 --samples 160
shot evening          evening --res 2400 --aspect 2 --samples 200
shot joint            joint   --res 1600 --aspect 1.5 --samples 144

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
