"""Renders one photo:

    python render.py <shot> --pieces pieces.json --out file.png [--light day|night] [--res 1024] [--samples 64] [--ghost]
    python render.py inside|joint|evening --pieces pieces.json --out file.png [--res 1024] [--samples 256] [--aspect 2]

Shots: plate, frame, osb, cork, fabric, glass, panes, porch. --solid leaves the windows out. --ghost keeps the dome's shadow and
light on the meadow but leaves the dome itself out, so the live 3D pieces can take its place. "porch" is the entrance by itself, cut out.
"""
import argparse, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import scene as S

ap = argparse.ArgumentParser()
ap.add_argument('shot')
ap.add_argument('--pieces', required=True)
ap.add_argument('--out', required=True)
ap.add_argument('--res', type=int, default=1024)
ap.add_argument('--samples', type=int, default=64)
ap.add_argument('--light', default='day')
ap.add_argument('--ghost', action='store_true')
ap.add_argument('--solid', action='store_true', help='no windows')
ap.add_argument('--no-porch', action='store_true', help='all 105 panels closed, before the door goes on')
ap.add_argument('--aspect', type=float, default=1.0, help='width / height (inside, joint and evening; the others are square)')
ap.add_argument('--crop', help='x0,y0,x1,y1 in fractions of the frame, y down')
# Run by the Blender app, our own arguments come after "--".
a = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])

t0 = time.time()
s = S.reset()
if a.shot in ('inside', 'joint', 'evening'):
    import interior
    getattr(interior, a.shot)(a.pieces)
else:
    S.light(a.light)
    cam = S.camera()
    S.ground()
    S.meadow(cam.location.y)
    S.grove()
    S.hills()
    S.deck()
    before = set(bpy.data.objects)
    if a.shot == 'porch':
        S.hide_from_camera(before)
        s.render.film_transparent = True
        S.door(S.house_mats())
    elif a.shot != 'plate':
        d = S.Dome(a.pieces)
        d.frames()
        if a.shot != 'frame':
            S.skin(d, a.shot, a.solid, cam, porch=not a.no_porch)
            S.living(a.light == 'night')
    if a.ghost:
        S.hide_from_camera(set(bpy.data.objects) - before)
s.render.resolution_x, s.render.resolution_y = a.res, round(a.res / a.aspect)
if a.crop:
    x0, y0, x1, y1 = map(float, a.crop.split(','))
    s.render.use_border = s.render.use_crop_to_border = True
    s.render.border_min_x, s.render.border_max_x = x0, x1
    s.render.border_min_y, s.render.border_max_y = 1 - y1, 1 - y0
s.cycles.samples = a.samples
s.render.image_settings.file_format = 'PNG'
s.render.filepath = a.out
print('SCENE', round(time.time() - t0, 1), 's', flush=True)
t0 = time.time()
bpy.ops.render.render(write_still=True)
print('RENDER', a.shot, a.light, 'ghost' if a.ghost else '', round(time.time() - t0, 1), 's', flush=True)
