"""One dome, one meadow, one camera: every exterior photo on the site comes from this scene.

The dome is the site's own geometry (src/lib/dome/pieces.ts, exported by export-pieces.mjs), built at
the size of a D'OME 6 in metres. The camera matches REF in src/lib/dome/plate.ts, so the photos line
up with the live three.js dome pixel for pixel.

Blender space: x right, y away from the camera, z up. three.js (x, y, z) -> Blender (x, -z, y).
"""
import json, math, random
import bpy
from mathutils import Matrix, Vector, noise

R = 6 / 2 / 0.985            # sphere radius of the D'OME 6, in metres
GROUND = -0.42               # the deck stands this far above the grass
DECK = 1.16 * R
TO_BLENDER = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
SUN_AZIMUTH = math.radians(-68)   # towards the camera's left, a little in front of the dome


# --------------------------------------------------------------------------- helpers
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'METAL'
    s.cycles.device = 'GPU'
    s.cycles.use_adaptive_sampling = True
    s.cycles.adaptive_threshold = 0.015
    s.cycles.use_denoising = True
    s.cycles.max_bounces = 8
    s.cycles.transparent_max_bounces = 24
    s.cycles.sample_clamp_indirect = 6
    s.cycles.caustics_reflective = s.cycles.caustics_refractive = False
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    s.unit_settings.system = 'METRIC'
    return s


def add(name, data, mat=None, parent=None, col=None):
    o = bpy.data.objects.new(name, data)
    (col or bpy.context.scene.collection).objects.link(o)
    for m in (mat if isinstance(mat, (list, tuple)) else [mat] if mat else []):
        data.materials.append(m)
    if parent:
        o.parent = parent
    return o


def mesh(name, verts, faces, uvs=None, attrs=None, smooth=False, face_mats=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    if uvs:
        layer = me.uv_layers.new(name='UVMap')
        flat = []
        for l in me.loops:
            flat.extend(uvs[l.vertex_index])
        layer.data.foreach_set('uv', flat)
    for key, vals in (attrs or {}).items():
        a = me.attributes.new(key, 'FLOAT', 'POINT')
        a.data.foreach_set('value', vals)
    if face_mats:
        me.polygons.foreach_set('material_index', face_mats)
    if smooth:
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.validate()
    me.update()
    return me


class N:
    """Tiny node-tree builder."""
    def __init__(self, name):
        self.mat = bpy.data.materials.new(name)
        self.mat.use_nodes = True
        self.t = self.mat.node_tree
        self.t.nodes.clear()
        self.out = self.t.nodes.new('ShaderNodeOutputMaterial')

    def n(self, kind, inputs=None, **props):
        node = self.t.nodes.new('ShaderNode' + kind)
        for k, v in props.items():
            setattr(node, k, v)
        for k, v in (inputs or {}).items():
            self.set(node.inputs[k], v)
        return node

    def set(self, sock, v):
        if isinstance(v, bpy.types.NodeSocket):
            self.t.links.new(v, sock)
        elif isinstance(v, bpy.types.Node):
            self.t.links.new(v.outputs[0], sock)
        else:
            sock.default_value = v

    def ramp(self, fac, stops):
        r = self.n('ValToRGB', {'Fac': fac})
        el = r.color_ramp.elements
        while len(el) < len(stops):
            el.new(0.5)
        for e, (p, c) in zip(el, stops):
            e.position = p
            e.color = hexc(c)
        return r.outputs['Color']

    def mix(self, fac, a, b, mode='MIX'):
        m = self.n('Mix', data_type='RGBA', blend_type=mode)
        self.set(m.inputs[0], fac)
        self.set(m.inputs[6], a)
        self.set(m.inputs[7], b)
        return m.outputs[2]

    def math(self, op, a, b=0.0, c=0.0):
        m = self.n('Math', operation=op)
        for i, v in enumerate((a, b, c)):
            self.set(m.inputs[i], v)
        return m.outputs[0]

    def attr(self, name):
        return self.n('Attribute', attribute_name=name).outputs['Fac']

    def finish(self, surface):
        self.set(self.out.inputs['Surface'], surface)
        return self.mat


def hexc(c):
    if not isinstance(c, str):
        return c if len(c) == 4 else (*c, 1)
    c = c.lstrip('#')
    lin = lambda v: v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return tuple(lin(int(c[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1,)


def haze(m, surface, amount=0.94, near=70.0, scale=520.0):
    """Air between the camera and far things: the look of distance without a slow volume."""
    d = m.n('CameraData').outputs['View Distance']
    f = m.math('SUBTRACT', 1, m.math('EXPONENT', m.math('DIVIDE', m.math('MULTIPLY', m.math('MAXIMUM', m.math('SUBTRACT', d, near), 0), -1), scale)))
    lp = m.n('LightPath').outputs['Is Camera Ray']
    f = m.math('MULTIPLY', m.math('MULTIPLY', f, amount), lp)
    e = m.n('Emission', {'Color': bpy.context.scene['haze'][:] if 'haze' in bpy.context.scene else (0.5, 0.5, 0.5, 1), 'Strength': 1})
    mx = m.n('MixShader')
    m.set(mx.inputs[0], f)
    m.set(mx.inputs[1], surface)
    m.set(mx.inputs[2], e)
    return mx.outputs[0]


# --------------------------------------------------------------------------- materials
def timber(name, light, mid, dark, scale=1.0, rough=0.62, coords='UV', bump=0.25, island=False, knots=True):
    """Planed timber with the grain running along U (UV in metres)."""
    m = N(name)
    co = m.n('TexCoord').outputs[coords]
    if island:
        rnd = m.n('NewGeometry').outputs['Random Per Island']
    else:
        rnd = m.attr('tint')
    shift = m.n('CombineXYZ', {'X': m.math('MULTIPLY', rnd, 37.0), 'Y': m.math('MULTIPLY', rnd, 19.0), 'Z': m.math('MULTIPLY', rnd, 7.0)})
    p = m.n('VectorMath', {0: co, 1: shift.outputs[0]}, operation='ADD').outputs[0]
    fine = m.n('TexNoise', {'Vector': m.n('Mapping', {'Vector': p, 'Scale': (2.2 * scale, 95 * scale, 60 * scale)}).outputs[0], 'Scale': 1, 'Detail': 6, 'Roughness': 0.6}).outputs['Fac']
    broad = m.n('TexNoise', {'Vector': m.n('Mapping', {'Vector': p, 'Scale': (0.55 * scale, 11 * scale, 8 * scale)}).outputs[0], 'Scale': 1, 'Detail': 3, 'Distortion': 0.5}).outputs['Fac']
    g = m.math('ADD', m.math('MULTIPLY', fine, 0.55), m.math('MULTIPLY', broad, 0.45))
    col = m.ramp(g, [(0.34, dark), (0.5, mid), (0.66, light)])
    if knots:
        v = m.n('TexVoronoi', {'Vector': m.n('Mapping', {'Vector': p, 'Scale': (1.1, 6.5, 6.5)}).outputs[0], 'Scale': 1})
        k = m.ramp(v.outputs['Distance'], [(0.02, '#3a2414'), (0.10, '#ffffff')])
        col = m.mix(0.55, col, k, 'MULTIPLY')
    val = m.math('ADD', 0.62, m.math('MULTIPLY', rnd, 0.62)) if island else m.math('MULTIPLY', rnd, 1.0)
    hsv = m.n('HueSaturation', {'Color': col, 'Value': val, 'Hue': m.math('ADD', 0.492, m.math('MULTIPLY', m.math('FRACT', m.math('MULTIPLY', rnd, 13.7)), 0.016))})
    b = m.n('Bump', {'Height': g, 'Strength': bump, 'Distance': 0.004})
    bsdf = m.n('BsdfPrincipled', {'Base Color': hsv.outputs[0], 'Roughness': rough, 'Normal': b.outputs[0], 'Specular IOR Level': 0.35})
    return m, bsdf


def mat_frame():
    m, wood = timber('Pine frame', '#e2bd8a', '#d0a56d', '#ab7d49')
    steel = m.n('BsdfPrincipled', {'Base Color': hexc('#a9adb0'), 'Metallic': 1.0, 'Roughness': 0.34})
    mx = m.n('MixShader')
    m.set(mx.inputs[0], m.attr('part'))
    m.set(mx.inputs[1], wood)
    m.set(mx.inputs[2], steel)
    return m.finish(mx)


def mat_simple(name, color, rough=0.7, **kw):
    m = N(name)
    return m.finish(m.n('BsdfPrincipled', {'Base Color': hexc(color), 'Roughness': rough, **kw}))


def mat_timber(name, *a, **k):
    m, b = timber(name, *a, **k)
    return m.finish(b)


def mat_osb():
    m = N('OSB')
    co = m.n('TexCoord').outputs['UV']
    v = m.n('TexVoronoi', {'Vector': m.n('Mapping', {'Vector': co, 'Scale': (14, 34, 1), 'Rotation': (0, 0, 0.6)}).outputs[0], 'Scale': 1, 'Randomness': 1.0})
    w = m.n('TexVoronoi', {'Vector': m.n('Mapping', {'Vector': co, 'Scale': (30, 13, 1), 'Rotation': (0, 0, -0.4)}).outputs[0], 'Scale': 1, 'Randomness': 1.0})
    a = m.n('SeparateColor', {'Color': v.outputs['Color']}).outputs[0]
    b = m.n('SeparateColor', {'Color': w.outputs['Color']}).outputs[1]
    f = m.math('ADD', m.math('MULTIPLY', a, 0.6), m.math('MULTIPLY', b, 0.4))
    col = m.ramp(f, [(0.1, '#a87a45'), (0.45, '#c79a5e'), (0.75, '#dcb67c'), (1.0, '#e9cb98')])
    return m.finish(m.n('BsdfPrincipled', {'Base Color': col, 'Roughness': 0.65, 'Normal': m.n('Bump', {'Height': f, 'Strength': 0.25, 'Distance': 0.003}).outputs[0]}))


def mat_cork():
    m = N('Expanded cork')
    co = m.n('TexCoord').outputs['UV']
    rnd = m.attr('tint')
    v = m.n('TexVoronoi', {'Vector': co, 'Scale': 95, 'Randomness': 1.0})
    g = m.n('SeparateColor', {'Color': v.outputs['Color']}).outputs[0]
    n = m.n('TexNoise', {'Vector': co, 'Scale': 7, 'Detail': 5}).outputs['Fac']
    f = m.math('ADD', m.math('MULTIPLY', g, 0.7), m.math('MULTIPLY', n, 0.35))
    col = m.ramp(f, [(0.12, '#241811'), (0.4, '#443021'), (0.66, '#5f4632'), (0.95, '#80624a')])
    # Boards of 1.0 x 0.5 m, with fine dark joints.
    br = m.n('TexBrick', {'Vector': co, 'Color1': (1, 1, 1, 1), 'Color2': (0.84, 0.84, 0.84, 1), 'Mortar': (0.18, 0.15, 0.13, 1), 'Scale': 1, 'Mortar Size': 0.004, 'Brick Width': 0.95, 'Row Height': 0.47})
    col = m.mix(1.0, col, br.outputs['Color'], 'MULTIPLY')
    hsv = m.n('HueSaturation', {'Color': col, 'Value': m.math('MULTIPLY', rnd, 1.12)})
    h = m.math('SUBTRACT', 1, m.math('MULTIPLY', v.outputs['Distance'], 1.6))
    b = m.n('Bump', {'Height': h, 'Strength': 0.7, 'Distance': 0.008})
    return m.finish(m.n('BsdfPrincipled', {'Base Color': hsv.outputs[0], 'Roughness': 0.92, 'Normal': b.outputs[0], 'Specular IOR Level': 0.2}))


def mat_fabric():
    m = N('Technical fabric')
    co = m.n('TexCoord').outputs['UV']
    n = m.n('TexNoise', {'Vector': co, 'Scale': 1.3, 'Detail': 3}).outputs['Fac']
    col = m.ramp(n, [(0.3, '#e4dccb'), (0.7, '#f3eee2')])
    front = m.n('BsdfPrincipled', {'Base Color': col, 'Roughness': 0.75, 'Specular IOR Level': 0.25})
    through = m.n('BsdfTranslucent', {'Color': hexc('#f0dcb8')})
    mx = m.n('MixShader', {0: 0.34})
    m.set(mx.inputs[1], front)
    m.set(mx.inputs[2], through)
    return m.finish(mx)


def mat_glass():
    """Panes that let light straight through (no slow refraction) and mirror the sky at the edges."""
    m = N('Glass')
    fr = m.n('Fresnel', {'IOR': 1.52}).outputs[0]
    # The inside face of a thin pane would reflect everything (total internal reflection): leave it clear.
    front = m.math('SUBTRACT', 1, m.n('NewGeometry').outputs['Backfacing'])
    f = m.math('MULTIPLY', m.math('MINIMUM', m.math('MULTIPLY', fr, 1.7), 1.0), front)
    clear = m.n('BsdfTransparent', {'Color': (0.95, 0.975, 0.965, 1)})
    gloss = m.n('BsdfGlossy', {'Color': (1, 1, 1, 1), 'Roughness': 0.012})
    mx = m.n('MixShader')
    m.set(mx.inputs[0], f)
    m.set(mx.inputs[1], clear)
    m.set(mx.inputs[2], gloss)
    return m.finish(mx)


def mat_glow(name, color, strength):
    m = N(name)
    return m.finish(m.n('Emission', {'Color': hexc(color), 'Strength': strength}))


# --------------------------------------------------------------------------- the dome
class Dome:
    def __init__(self, path):
        self.pieces = json.load(open(path))
        self.m = Matrix.Scale(R, 4) @ TO_BLENDER
        for p in self.pieces:
            r = p['rest']
            p['M'] = self.m @ Matrix([[r[c * 4 + row] for c in range(4)] for row in range(4)])
            p['N'] = (TO_BLENDER.to_3x3() @ Vector(p['normal'])).normalized()
            p['C'] = self.m @ Vector(p['centroid'])
            p['V'] = [self.m @ Vector(c) for c in p['corners']]

    def merged(self, key, pick, name):
        """All pieces of one kind as a single mesh, UV in metres."""
        verts, faces, uvs, part, tint = [], [], [], [], []
        for p in self.pieces:
            if not pick(p):
                continue
            g, M, base = p[key], p['M'], len(verts)
            pos = g['position']
            verts += [M @ Vector(pos[i:i + 3]) for i in range(0, len(pos), 3)]
            faces += [[base + i for i in g['index'][k:k + 3]] for k in range(0, len(g['index']), 3)]
            uvs += [(g['uv'][i] * R, g['uv'][i + 1] * R) for i in range(0, len(g['uv']), 2)]
            part += g['part']
            tint += g['tint']
        return mesh(name, verts, faces, uvs, {'part': part, 'tint': tint}, smooth=key == 'cloth')

    def frames(self, pick=lambda p: True):
        return add('Frames', self.merged('frame', pick, 'Frames'), mat_frame())

    def edges(self, pick):
        seen = {}
        for p in self.pieces:
            if not pick(p):
                continue
            for i in range(3):
                a, b = p['V'][i], p['V'][(i + 1) % 3]
                k = tuple(sorted((tuple(round(x, 3) for x in a), tuple(round(x, 3) for x in b))))
                seen.setdefault(k, [a, b, Vector()])[2] += p['N']
        return list(seen.values())

    def battens(self, pick, width, lift, thick, mat, name='Battens'):
        """Cover strips over the joints between triangles."""
        verts, faces, uvs, tint = [], [], [], []
        for n, (a, b, nn) in enumerate(self.edges(pick)):
            up = nn.normalized()
            d = (b - a).normalized()
            s = up.cross(d).normalized()
            t = 0.86 + ((n * 0.6180339) % 1) * 0.24
            sec = [(-width / 2, lift), (width / 2, lift), (width / 2, lift + thick * 0.7), (width / 2 - 0.004, lift + thick), (-width / 2 + 0.004, lift + thick), (-width / 2, lift + thick * 0.7)]
            for i in range(6):
                (x0, z0), (x1, z1) = sec[i], sec[(i + 1) % 6]
                base = len(verts)
                w = math.hypot(x1 - x0, z1 - z0)
                verts += [a + s * x0 + up * z0, b + s * x0 + up * z0, b + s * x1 + up * z1, a + s * x1 + up * z1]
                L = (b - a).length
                uvs += [(n * 1.7, i * .3), (n * 1.7 + L, i * .3), (n * 1.7 + L, i * .3 + w), (n * 1.7, i * .3 + w)]
                tint += [t] * 4
                faces.append([base, base + 3, base + 2, base + 1])
        return add(name, mesh(name, verts, faces, uvs, {'tint': tint, 'part': [0] * len(tint)}), mat)

    def boards(self, pick, mat, name, both=None):
        """Plain cover panels: outside material, and `both` on the inside face."""
        me = self.merged('panel', pick, name)
        o = add(name, me, [mat, both or mat])
        part = [0.0] * len(me.vertices)
        me.attributes['part'].data.foreach_get('value', part)
        me.polygons.foreach_set('material_index', [1 if part[p.vertices[0]] > 0.5 else 0 for p in me.polygons])
        return o

    def cloth(self, pick, mat):
        me = self.merged('cloth', pick, 'Cloth')
        o = add('Cloth', me, mat)
        w = o.modifiers.new('weld', 'WELD')
        w.merge_threshold = 0.004
        return o

    def shingles(self, pick, mat):
        """Real cedar shingles: level rows that carry on from one triangle to the next."""
        rnd = random.Random(5)
        verts, faces, uvs = [], [], []
        exposure = 0.185
        ring_slope = {}
        for ring in range(1, 6):
            sl = [(p['M'].to_3x3().normalized() @ self.up_slope(p)).z for p in self.pieces if p['ring'] == ring]
            ring_slope[ring] = sum(sl) / len(sl)
        for p in self.pieces:
            if not pick(p):
                continue
            M = p['M']
            rot = M.to_3x3().normalized()
            v = self.up_slope(p)
            h = Vector((v.y, -v.x, 0))
            slope = (rot @ v).z
            inset = 1 - 0.016 / (p['inradius'] * R)
            tri = [Vector((x * R * inset, y * R * inset)) for x, y in p['outline']]
            tri2 = [(t.x * h.x + t.y * h.y, t.x * v.x + t.y * v.y) for t in tri]
            zc = M.translation.z
            dz = exposure * ring_slope[p['ring']]
            vs = [t[1] for t in tri2]
            k0 = math.floor((zc + min(vs) * slope) / dz)
            k1 = math.ceil((zc + max(vs) * slope) / dz)
            hs = [t[0] for t in tri2]
            for k in range(k0, k1):
                lo, hi = (k * dz - zc) / slope, ((k + 1) * dz - zc) / slope
                x = min(hs) - rnd.random() * 0.15
                while x < max(hs):
                    w = 0.085 + rnd.random() * 0.12
                    drop = (rnd.random() - 0.5) * 0.016
                    poly = clip([(x + 0.0025, lo + drop), (x + w - 0.0025, lo + drop), (x + w - 0.0025, hi + 0.012), (x + 0.0025, hi + 0.012)], tri2)
                    x += w
                    if len(poly) < 3 or area(poly) < 2e-4:
                        continue
                    tilt = 0.016 + rnd.random() * 0.009
                    ox, oy = rnd.random() * 9, rnd.random() * 9
                    lift = lambda q: 0.0365 + 0.005 + tilt * max(0, 1 - (q[1] - lo) / (hi - lo))
                    top = [M.translation + rot @ (Vector((h.x * q[0] + v.x * q[1], h.y * q[0] + v.y * q[1], lift(q)))) for q in poly]
                    low = [M.translation + rot @ (Vector((h.x * q[0] + v.x * q[1], h.y * q[0] + v.y * q[1], 0.0365))) for q in poly]
                    base, n = len(verts), len(poly)
                    verts += top + low
                    uvs += [(q[1] + ox, q[0] + oy) for q in poly] * 2
                    faces.append(list(range(base, base + n)))
                    faces += [[base + (i + 1) % n, base + i, base + n + i, base + n + (i + 1) % n] for i in range(n)]
        return add('Shingles', mesh('Shingles', verts, faces, uvs), mat)

    @staticmethod
    def up_slope(p):
        """Direction in the face's plane that climbs fastest."""
        rot = Matrix([[p['rest'][c * 4 + row] for c in range(3)] for row in range(3)])
        g = Vector((rot[1][0], rot[1][1], 0))
        return g.normalized() if g.length > 0.02 else Vector((0, 1, 0))


def area(poly):
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(poly, poly[1:] + poly[:1]))) / 2


def clip(poly, tri):
    """Sutherland-Hodgman against a triangle."""
    if (tri[1][0] - tri[0][0]) * (tri[2][1] - tri[0][1]) - (tri[2][0] - tri[0][0]) * (tri[1][1] - tri[0][1]) < 0:
        tri = tri[::-1]
    for i in range(3):
        a, b = tri[i], tri[(i + 1) % 3]
        side = lambda q: (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])
        out = []
        for j, q in enumerate(poly):
            r = poly[(j + 1) % len(poly)]
            sq, sr = side(q), side(r)
            if sq >= 0:
                out.append(q)
            if sq * sr < 0:
                t = sq / (sq - sr)
                out.append((q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t))
        poly = out
        if len(poly) < 3:
            return []
    return poly


# --------------------------------------------------------------------------- the house
# The five pentagons at window height are glass; the door sits midway between two of them.
PENTAGONS = [(-22.3 + 72 * k) for k in range(5)]
DOOR_AZIMUTH = math.radians(13.7)


def windows(d, shut=()):
    """Triangles around the five-sided vertices at 0.63 R. `shut`: which of the five stay closed, by number."""
    open_ = [a for k, a in enumerate(PENTAGONS) if k not in shut]
    glass = set()
    for p in d.pieces:
        for c in p['corners']:
            if abs(c[1] - 0.63) < 0.02 and any(abs((math.degrees(math.atan2(c[0], c[2])) - a + 180) % 360 - 180) < 2 for a in open_):
                glass.add(p['index'])
    return glass


def box(name, x, y, z, mat, frame=None, bevel=0.006, tint=1.0, along='z'):
    """A softened box from ranges, with UVs in metres and the grain along the chosen axis."""
    verts, faces, uvs = [], [], []
    X, Y, Z = x, y, z
    quads = [
        [(0, 0, 0), (0, 1, 0), (1, 1, 0), (1, 0, 0)], [(0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)],
        [(0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)], [(0, 1, 0), (0, 1, 1), (1, 1, 1), (1, 1, 0)],
        [(0, 0, 0), (0, 0, 1), (0, 1, 1), (0, 1, 0)], [(1, 0, 0), (1, 1, 0), (1, 1, 1), (1, 0, 1)],
    ]
    ai = 'xyz'.index(along)
    for q in quads:
        b = len(verts)
        pts = [Vector((X[i], Y[j], Z[k])) for i, j, k in q]
        flat = [i for i in range(3) if len({round(p[i], 6) for p in pts}) > 1]
        u = ai if ai in flat else flat[0]
        v = [i for i in flat if i != u][0]
        verts += pts
        uvs += [(p[u] + tint * 7, p[v] + tint * 3) for p in pts]
        faces.append([b, b + 1, b + 2, b + 3])
    me = mesh(name, verts, faces, uvs, {'tint': [tint] * len(verts), 'part': [0] * len(verts)})
    o = add(name, me, mat, parent=frame)
    if bevel:
        w = o.modifiers.new('weld', 'WELD')
        w.merge_threshold = 1e-5
        m = o.modifiers.new('bevel', 'BEVEL')
        m.width = bevel
        m.segments = 2
    return o


def door(mats):
    """A small timber porch that comes straight out of the curve, with a boarded door set back in it."""
    e = bpy.data.objects.new('Door', None)
    bpy.context.scene.collection.objects.link(e)
    e.rotation_euler = (0, 0, DOOR_AZIMUTH)       # local -y points out of the door
    rnd = random.Random(8)
    W, H, OUT, IN = 1.02, 2.14, 3.34, 2.30
    wall, trim, dark = mats['cedar'], mats['trim'], mats['metal']
    for side in (-1, 1):
        x0, x1 = sorted((side * W / 2, side * (W / 2 + 0.075)))
        box('Cheek', (x0, x1), (-OUT + 0.02, -IN), (0, H), wall, e, tint=rnd.uniform(.85, 1.1), along='z')
        box('Post', (x0 - 0.008, x1 + 0.008), (-OUT - 0.012, -OUT + 0.03), (0, H + 0.02), trim, e, tint=rnd.uniform(.9, 1.1))
    box('Roof', (-W / 2 - 0.16, W / 2 + 0.16), (-OUT - 0.13, -IN + 0.25), (H, H + 0.07), trim, e, tint=.95, along='x')
    box('Roof top', (-W / 2 - 0.175, W / 2 + 0.175), (-OUT - 0.145, -IN + 0.25), (H + 0.07, H + 0.082), dark, e, bevel=0.002)
    box('Step', (-W / 2 - 0.05, W / 2 + 0.05), (-OUT - 0.02, -IN), (0, 0.035), trim, e, tint=1.0, along='x')
    # The leaf: vertical boards with a tall narrow pane.
    y = -OUT + 0.20
    n = 7
    bw = W / n
    for i in range(n):
        x0 = -W / 2 + i * bw
        if i == 4:
            box('Pane', (x0 + 0.012, x0 + bw - 0.012), (y + 0.012, y + 0.02), (0.42, H - 0.24), mats['glass'], e, bevel=0)
            box('Low', (x0, x0 + bw - 0.004), (y, y + 0.045), (0.035, 0.42), mats['door'], e, bevel=.003, tint=rnd.uniform(.85, 1.1))
            box('Top', (x0, x0 + bw - 0.004), (y, y + 0.045), (H - 0.24, H - 0.01), mats['door'], e, bevel=.003, tint=rnd.uniform(.85, 1.1))
        else:
            box('Board', (x0, x0 + bw - 0.004), (y, y + 0.045), (0.035, H - 0.01), mats['door'], e, bevel=.003, tint=rnd.uniform(.85, 1.1))
    box('Handle', (-W / 2 + 0.085, -W / 2 + 0.107), (y - 0.05, y - 0.028), (0.86, 1.32), dark, e, bevel=0.004)
    for z in (0.92, 1.26):
        box('Stud', (-W / 2 + 0.088, -W / 2 + 0.104), (y - 0.03, y), (z - 0.008, z + 0.008), dark, e, bevel=0)
    # Porch lamp
    box('Lamp', (W / 2 - 0.27, W / 2 - 0.21), (-OUT + 0.06, -OUT + 0.12), (H - 0.022, H - 0.002), mats['lamp'], e, bevel=0.004)
    return e


def house_mats():
    g = {
        'cedar': mat_timber('Cedar boards', '#b7905f', '#957042', '#6a4b2b', rough=0.72),
        'trim': mat_timber('Dark trim', '#7d5636', '#614026', '#432b18', rough=0.6),
        'door': mat_timber('Door boards', '#2f5548', '#28493d', '#1d372e', rough=0.55, knots=False),
        'metal': mat_simple('Dark metal', '#23282a', 0.42, Metallic=0.7),
        'glass': mat_glass(),
        'lining': mat_timber('Lining', '#ecd3a6', '#dfbf8b', '#c79f68', rough=0.55, scale=0.7),
    }
    night = bpy.context.scene.get('night', 0)
    g['lamp'] = mat_glow('Porch lamp', '#ffc887', 12 if night else 1.2)
    return g


def skin(d, cover, solid_only=False, camera=None, porch=True, shut=()):
    """Cover the frames: 'osb' (shingles outside), 'cork', 'fabric', 'glass', or 'panes'
    (glass towards the camera, lined OSB behind: what one window looks into). `shut`: see windows()."""
    m = house_mats()
    glass = set(range(105)) if cover == 'glass' else set() if solid_only or cover == 'fabric' else windows(d, shut)
    if cover == 'panes':
        glass = {p['index'] for p in d.pieces if p['N'].dot(camera.location - p['C']) > 0}
    solid = lambda p: p['index'] not in glass
    pane = lambda p: p['index'] in glass
    if cover in ('osb', 'panes'):
        d.boards(solid, mat_osb(), 'OSB', m['lining'])
        d.shingles(solid, shingle_mat())
        if cover == 'osb':
            d.battens(lambda p: True, 0.056, 0.030, 0.044, m['trim'])
    elif cover == 'cork':
        d.boards(solid, mat_cork(), 'Cork', m['lining'])
        d.battens(pane, 0.075, 0.032, 0.022, m['trim'])
    elif cover == 'fabric':
        d.cloth(solid, mat_fabric())
    if glass:
        d.boards(pane, m['glass'], 'Panes')
    if cover == 'glass' or cover == 'panes':
        d.battens(pane, 0.062, 0.032, 0.018, m['trim'])
    if porch:
        door(m)


def shingle_mat():
    """Cedar shingles, each its own tone, a few silvered by the weather."""
    m, _ = timber('Cedar shingle', '#b8885a', '#8f653f', '#5d412a', scale=0.8, rough=0.8, bump=0.6, island=True, knots=False)
    return m.finish([n for n in m.t.nodes if n.type == 'BSDF_PRINCIPLED'][0])


def ball(name, loc, r, mat, parent=None, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=r, location=loc)
    o = bpy.context.object
    o.name = name
    o.scale = scale
    o.data.materials.append(mat)
    o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    if parent:
        o.parent = parent
    return o


def point(loc, watts, color=(1.0, 0.62, 0.30), r=0.12):
    l = bpy.data.lights.new('Lamp', 'POINT')
    l.energy = watts
    l.color = color
    l.shadow_soft_size = r
    o = add('Lamp', l)
    o.location = loc
    return o


def living(night=False, alone=True):
    """What you glimpse through the windows: a partition with shelves, a pendant, a plant.
    Not alone: the lamps and the rest of the room come from interior.py."""
    pine = mat_timber('Furniture', '#e3c08f', '#d2a873', '#b0834f')
    linen = mat_simple('Linen', '#d9d2c2', 0.9)
    green = mat_simple('Plant', '#3f5a34', 0.6)
    glow = mat_glow('Pendant', '#ffcf94', 7 if night else 0.9)
    box('Partition', (-1.5, 1.5), (0.95, 1.02), (0, 2.05), pine, tint=.95, along='x')
    rnd = random.Random(4)
    for k, z in enumerate((1.0, 1.36, 1.72)):
        box('Shelf', (-1.35, 0.3), (0.68, 0.95), (z, z + 0.03), pine, tint=1.02, along='x')
        x = -1.3
        while x < 0.1:
            w = rnd.uniform(0.02, 0.05)
            if rnd.random() < 0.75:
                hh = rnd.uniform(0.18, 0.27)
                col = rnd.choice(('#8c3f2a', '#1e3d34', '#d49a2a', '#e6dfd0', '#54636b', '#6d4a31', '#c9b48a'))
                box('Book', (x, x + w), (0.72, 0.9), (z + 0.03, z + 0.03 + hh), mat_simple('Book ' + col, col, 0.8), bevel=0.001)
            x += w + (0.004 if rnd.random() < 0.8 else 0.12)
    if alone:
        ball('Pendant', (0.05, -0.35, 2.02), 0.19, glow, scale=(1, 1, 0.86))
        ball('Pendant 2', (-1.15, -0.2, 1.62), 0.11, glow)
        for i in range(46):
            a, b = rnd.random() * math.tau, rnd.uniform(0.2, 1.1)
            o = ball('Leaf', (0.95 + math.cos(a) * 0.26 * b, 0.35 + math.sin(a) * 0.26 * b, 1.25 + rnd.uniform(-.25, .55)), 0.10, green, scale=(1, 0.36, 0.1))
            o.rotation_euler = (rnd.uniform(-.7, .7), rnd.uniform(-.7, .7), a)
    box('Bed', (-1.9, -0.4), (1.2, 2.3), (0.0, 0.45), linen, bevel=0.05)
    if night:
        if alone:
            point((0.05, -0.35, 1.75), 58)
            point((-1.15, -0.2, 1.42), 22)
            point((0.3, 1.7, 1.5), 36)
            point((0.1, -0.2, 2.35), 16)
        a = DOOR_AZIMUTH
        point((math.sin(a) * 3.22 + 0.2, -math.cos(a) * 3.22, 1.98), 5, r=0.04)


def hide_from_camera(objects):
    """The object still throws its shadow and its light, but the camera sees through it."""
    for o in objects:
        o.visible_camera = False


# --------------------------------------------------------------------------- the deck
def deck():
    """A round platform of boards on ground screws, boards running away from the camera."""
    rnd = random.Random(3)
    verts, faces, uvs, tint = [], [], [], []
    def plank(x0, x1, y0a, y1a, y0b, y1b, z0, z1, t):
        base = len(verts)
        p = [(x0, y0a), (x1, y0b), (x1, y1b), (x0, y1a)]
        verts.extend([Vector((x, y, z1)) for x, y in p] + [Vector((x, y, z0)) for x, y in p])
        ox, oy = rnd.random() * 9, rnd.random() * 9
        uvs.extend([(y + ox, x + oy) for x, y in p] + [(y + ox, x + oy + 0.03) for x, y in p])
        tint.extend([t] * 8)
        faces.extend([[base, base + 1, base + 2, base + 3], [base + 3, base + 2, base + 6, base + 7], [base + 1, base, base + 4, base + 5], [base, base + 3, base + 7, base + 4], [base + 2, base + 1, base + 5, base + 6]])
    w = 0.142
    x = -DECK
    while x < DECK - 0.01:
        a, b = x + 0.003, min(x + w - 0.003, DECK)
        ya, yb = math.sqrt(max(DECK**2 - a * a, 0)), math.sqrt(max(DECK**2 - b * b, 0))
        cuts = [-1, rnd.uniform(-0.3, 0.3), 1]
        for c0, c1 in zip(cuts, cuts[1:]):
            g = 0.0015
            plank(a, b, ya * c0 + g, ya * c1 - g, yb * c0 + g, yb * c1 - g, -0.03, 0, 0.84 + rnd.random() * 0.3)
        x += w
    top = add('Deck', mesh('Deck', verts, faces, uvs, {'tint': tint, 'part': [0] * len(tint)}), mat_timber('Deck boards', '#c7a074', '#ad8358', '#83603f', rough=0.7))
    # Rim joist
    verts, faces, uvs, tint = [], [], [], []
    n = 96
    for i in range(n):
        for z, r in ((-0.032, DECK - 0.012), (-0.20, DECK - 0.012)):
            t = i / n * math.tau
            verts.append(Vector((math.cos(t) * r, math.sin(t) * r, z)))
            uvs.append((t * r, z))
            tint.append(0.95)
        j = (i + 1) % n
        faces.append([i * 2, i * 2 + 1, j * 2 + 1, j * 2])
    add('Rim', mesh('Rim', verts, faces, uvs, {'tint': tint, 'part': [0] * len(tint)}, smooth=True), mat_timber('Rim joist', '#b88f62', '#9a7249', '#735334', knots=False))
    # Two steps up to the door
    e = bpy.data.objects.new('Steps', None)
    bpy.context.scene.collection.objects.link(e)
    e.rotation_euler = (0, 0, DOOR_AZIMUTH)
    tread = mat_timber('Treads', '#c7a074', '#ad8358', '#83603f', rough=0.7)
    for k, (out, z) in enumerate(((0.36, -0.14), (0.72, -0.28))):
        for j in range(2):
            y1 = -DECK - out + 0.36 - j * 0.178
            box('Tread', (-0.72, 0.72), (y1 - 0.172, y1), (z - 0.035, z), tread, e, tint=0.9 + 0.1 * ((k + j) % 2), along='x')
    for side in (-0.62, 0.62):
        box('Stringer', (side - 0.03, side + 0.03), (-DECK - 0.70, -DECK + 0.02), (GROUND - 0.1, -0.315), tread, e, tint=.85, along='y')
        box('Stringer', (side - 0.03, side + 0.03), (-DECK - 0.34, -DECK + 0.02), (-0.32, -0.175), tread, e, tint=.85, along='y')
    # Ground screws
    steel = mat_simple('Galvanised', '#8d9294', 0.45, Metallic=0.9)
    for k, r in ((14, DECK - 0.35), (6, DECK * 0.5)):
        for i in range(k):
            t = (i + 0.5) / k * math.tau
            bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.038, depth=0.6, location=(math.cos(t) * r, math.sin(t) * r, GROUND + 0.05))
            bpy.context.object.data.materials.append(steel)
    return top


# --------------------------------------------------------------------------- the meadow
def height(x, y):
    d = math.hypot(x, y)
    h = noise.noise(Vector((x * 0.035, y * 0.035, 3.1))) * 0.7 + noise.noise(Vector((x * 0.12, y * 0.12, 9.7))) * 0.12
    return GROUND + h * min(1, max(0, (d - 5.5) / 14)) + max(0, y - 60) * 0.006


def ground():
    m = N('Ground')
    co = m.n('TexCoord').outputs['Object']
    n = m.n('TexNoise', {'Vector': co, 'Scale': 0.22, 'Detail': 8, 'Roughness': 0.65}).outputs['Fac']
    col = m.ramp(n, [(0.3, '#5b5a2c'), (0.5, '#8d7c42'), (0.7, '#b39a58')])
    fine = m.n('TexNoise', {'Vector': co, 'Scale': 9.0, 'Detail': 9, 'Roughness': 0.72}).outputs['Fac']
    earth = m.ramp(fine, [(0.32, '#7d6340'), (0.5, '#ab8a5c'), (0.68, '#cdb083')])
    col = m.mix(m.attr('path'), col, earth)
    s = m.n('BsdfPrincipled', {'Base Color': col, 'Roughness': 0.95, 'Specular IOR Level': 0.1, 'Normal': m.n('Bump', {'Height': fine, 'Strength': 0.9, 'Distance': 0.05}).outputs[0]})
    mat = m.finish(haze(m, s.outputs[0]))
    verts, faces = [], []
    xs = [(-1 + 2 * i / 360) for i in range(361)]
    ys = [(j / 420) for j in range(421)]
    for v in ys:
        y = -34 + 680 * v ** 2.1
        for u in xs:
            x = u * (34 + 460 * v ** 1.7)
            verts.append((x, y, height(x, y) if y < 420 else height(x, 420)))
    W = len(xs)
    for j in range(len(ys) - 1):
        for i in range(W - 1):
            a = j * W + i
            faces.append([a, a + 1, a + W + 1, a + W])
    worn = [max(0.0, min(1.0, 1 - (path_distance(x, y) - 0.38) / 0.45)) if -19 < y < 0 and abs(x) < 7 else 0.0 for x, y, _ in verts]
    return add('Ground', mesh('Ground', verts, faces, attrs={'path': worn}, smooth=True), mat)


def mat_grass():
    m = N('Grass')
    t = m.attr('tone')
    h = m.attr('tall')
    rnd = m.n('ObjectInfo').outputs['Random']
    dry = m.ramp(h, [(0.0, '#6d6330'), (0.35, '#b2954d'), (1.0, '#e0c07c')])
    green = m.ramp(h, [(0.0, '#39451f'), (0.6, '#71793a'), (1.0, '#a8a259')])
    g = m.math('GREATER_THAN', m.math('ADD', m.math('MULTIPLY', t, 0.7), m.math('MULTIPLY', rnd, 0.3)), 0.62)
    col = m.mix(g, dry, green)
    a = m.n('BsdfDiffuse', {'Color': col})
    b = m.n('BsdfTranslucent', {'Color': col})
    mx = m.n('MixShader', {0: 0.42})
    m.set(mx.inputs[1], a)
    m.set(mx.inputs[2], b)
    return m.finish(haze(m, mx.outputs[0]))


def grass_patch(seed, size, blades, tall, mat, seeds=False):
    rnd = random.Random(seed)
    verts, faces, tone, tallness = [], [], [], []
    clumps = [(rnd.uniform(-.5, .5) * size, rnd.uniform(-.5, .5) * size, rnd.random()) for _ in range(max(6, blades // 26))]
    for _ in range(blades):
        cx, cy, ct = rnd.choice(clumps)
        x, y = cx + rnd.gauss(0, 0.055), cy + rnd.gauss(0, 0.055)
        h = tall * (0.45 + 0.75 * rnd.random()) * (0.7 + 0.5 * ct)
        t = rnd.random() * math.tau
        lean = (0.10 + rnd.random() * 0.42) * h
        w = 0.0032 + rnd.random() * 0.0036
        dx, dy = math.cos(t), math.sin(t)
        sx, sy = -dy * w, dx * w
        base = len(verts)
        for k, (hh, ll, ww) in enumerate(((0, 0, 1), (0.42, 0.16, 0.9), (0.78, 0.55, 0.6), (1.0, 1.0, 0.12))):
            px, py, pz = x + dx * lean * ll + 0.10 * lean * ll, y + dy * lean * ll, h * hh * (1 - 0.12 * ll)
            verts += [(px - sx * ww, py - sy * ww, pz), (px + sx * ww, py + sy * ww, pz)]
            tone += [ct] * 2
            tallness += [hh] * 2
        faces += [[base + i, base + i + 1, base + i + 3, base + i + 2] for i in (0, 2, 4)]
        if seeds and rnd.random() < 0.3:   # seed heads
            px, py, pz = x + dx * lean * 1.05, y + dy * lean * 1.05, h * 0.9
            b2 = len(verts)
            for (ox, oz) in ((0, -0.03), (0.007, 0.0), (0, 0.05), (-0.007, 0.0)):
                verts.append((px + ox * -dy, py + ox * dx, pz + oz))
                tone.append(0)
                tallness.append(1)
            faces.append([b2, b2 + 1, b2 + 2, b2 + 3])
    me = mesh(f'Patch{seed}', verts, faces, attrs={'tone': tone, 'tall': tallness})
    return add(f'Patch{seed}', me, mat)


def scatter(child, points, name):
    """Instances `child` on small quads: [x, y, z, rotation, scale]."""
    verts, faces = [], []
    for x, y, z, r, s in points:
        b = len(verts)
        for k in range(4):
            t = r + k * math.tau / 4 + math.tau / 8
            verts.append((x + math.cos(t) * s * 0.70711, y + math.sin(t) * s * 0.70711, z))
        faces.append([b, b + 1, b + 2, b + 3])
    host = add(name, mesh(name, verts, faces))
    child.parent = host
    host.instance_type = 'FACES'
    host.use_instance_faces_scale = True
    host.instance_faces_scale = 1.0
    host.show_instancer_for_render = False
    return host


def path_distance(x, y):
    """Distance to the trodden path that curves from the door towards the lower left of the picture."""
    best = 99.0
    for i in range(41):
        t = i / 40
        a, b, c, d = (1.02, -4.25), (1.75, -7.5), (0.1, -10.5), (-2.3, -18.0)
        k = 1 - t
        px = k**3 * a[0] + 3 * k * k * t * b[0] + 3 * k * t * t * c[0] + t**3 * d[0]
        py = k**3 * a[1] + 3 * k * k * t * b[1] + 3 * k * t * t * c[1] + t**3 * d[1]
        best = min(best, math.hypot(x - px, y - py))
    return best


def meadow(cam_y, turn=0.0):
    """Grass as far as the camera at (0, cam_y) sees. `turn`: how far the caller will turn it all round afterwards."""
    rnd = random.Random(11)
    mat = mat_grass()
    near = [grass_patch(i, 1.1, 620, 0.46, mat, seeds=True) for i in range(4)]
    far = [grass_patch(20 + i, 2.6, 900, 0.5, mat) for i in range(3)]
    pts = [[] for _ in near]
    y = cam_y + 4.5
    while y < 34:
        half = 9 + (y - cam_y) * 0.62
        x = -half - 6
        while x < half - 3:
            px, py = x + rnd.uniform(-.4, .4), y + rnd.uniform(-.4, .4)
            d = math.hypot(px, py)
            wx, wy = px * math.cos(turn) - py * math.sin(turn), px * math.sin(turn) + py * math.cos(turn)
            sx = wx * math.cos(DOOR_AZIMUTH) + wy * math.sin(DOOR_AZIMUTH)
            sy = -wx * math.sin(DOOR_AZIMUTH) + wy * math.cos(DOOR_AZIMUTH)
            on_steps = abs(sx) < 1.15 and -DECK - 1.25 < sy < 0
            if d > DECK - 0.75 and not on_steps:
                low = 0.42 if d < DECK + 0.2 else (0.62 + 0.38 * min(1, (d - DECK - 0.2) / 2.2))
                if y < 0:
                    trod = path_distance(wx, wy)
                    if trod < 0.42:
                        if rnd.random() < 0.45:
                            x += 0.62
                            continue
                        low = 0.16
                    elif trod < 1.25:
                        low *= 0.3 + 0.7 * (trod - 0.42) / 0.83
                dens = noise.noise(Vector((px * 0.16, py * 0.16, 1.7)))
                pts[rnd.randrange(4)].append((px, py, height(px, py) - 0.01, rnd.random() * math.tau, low * (0.86 + 0.42 * rnd.random() + 0.3 * dens)))
            x += 0.62
        y += 0.62
    for i, p in enumerate(pts):
        scatter(near[i], p, f'Near{i}')
    pts = [[] for _ in far]
    y = 32
    while y < 330:
        step = 1.5 + (y - 32) * 0.02
        half = 12 + (y - cam_y) * 0.62
        x = -half - 14
        while x < half:
            px, py = x + rnd.uniform(-.5, .5) * step, y + rnd.uniform(-.5, .5) * step
            pts[rnd.randrange(3)].append((px, py, height(px, py) - 0.02, rnd.random() * math.tau, (0.95 + 0.5 * rnd.random()) * (1 + (y - 32) * 0.006)))
            x += step
        y += step
    for i, p in enumerate(pts):
        scatter(far[i], p, f'Far{i}')


# --------------------------------------------------------------------------- the trees
def mat_leaves():
    m = N('Leaves')
    r = m.n('NewGeometry').outputs['Random Per Island']
    o = m.n('ObjectInfo').outputs['Random']
    col = m.ramp(m.math('ADD', m.math('MULTIPLY', r, 0.75), m.math('MULTIPLY', o, 0.25)), [(0.0, '#223220'), (0.5, '#465a34'), (1.0, '#7c8a55')])
    a = m.n('BsdfPrincipled', {'Base Color': col, 'Roughness': 0.55, 'Specular IOR Level': 0.3})
    b = m.n('BsdfTranslucent', {'Color': col})
    mx = m.n('MixShader', {0: 0.3})
    m.set(mx.inputs[1], a)
    m.set(mx.inputs[2], b)
    return m.finish(haze(m, mx.outputs[0]))


def mat_bark():
    m = N('Bark')
    co = m.n('TexCoord').outputs['Object']
    n = m.n('TexNoise', {'Vector': m.n('Mapping', {'Vector': co, 'Scale': (9, 9, 2.4)}).outputs[0], 'Scale': 1, 'Detail': 6}).outputs['Fac']
    # Cork oaks are stripped: the lower trunk is rust red, the rest grey and rough.
    z = m.n('SeparateXYZ', {'Vector': co}).outputs[2]
    col = m.mix(m.math('LESS_THAN', z, 2.0), m.ramp(n, [(0.3, '#4b4138'), (0.7, '#8c7f70')]), m.ramp(n, [(0.3, '#4a2414'), (0.7, '#8a4a28')]))
    s = m.n('BsdfPrincipled', {'Base Color': col, 'Roughness': 0.95, 'Normal': m.n('Bump', {'Height': n, 'Strength': 1.0, 'Distance': 0.05}).outputs[0]})
    return m.finish(haze(m, s.outputs[0]))


def tree(seed, bark, leaves, leaf=0.105, count=30000):
    """A cork oak: short thick leaning trunk, twisting limbs, a dense rounded crown."""
    rnd = random.Random(seed)
    verts, faces, mats = [], [], []
    def limb(a, b, ra, rb, sides=9):
        d = (b - a).normalized()
        s = d.cross(Vector((0.3, 0.5, 0.8))).normalized()
        t = d.cross(s)
        base = len(verts)
        for p, r in ((a, ra), (b, rb)):
            for k in range(sides):
                w = k / sides * math.tau
                verts.append(p + (s * math.cos(w) + t * math.sin(w)) * r)
        for k in range(sides):
            faces.append([base + k, base + (k + 1) % sides, base + sides + (k + 1) % sides, base + sides + k])
            mats.append(0)
    tips = []
    def grow(p, d, r, length, depth):
        for _ in range(3):
            q = p + d * (length / 3)
            limb(p, q, r, r * 0.88)
            p, r = q, r * 0.88
            d = (d + Vector((rnd.gauss(0, .2), rnd.gauss(0, .2), rnd.gauss(0.05, .12)))).normalized()
        if depth <= 1:
            tips.append(p)
        if depth == 0:
            return
        n = rnd.choice((2, 3)) if depth == 3 else 3
        off = rnd.random() * math.tau
        for k in range(n):
            t = off + k * math.tau / n + rnd.gauss(0, .35)
            out = Vector((math.cos(t), math.sin(t), rnd.uniform(0.25, 1.15)))
            grow(p, (d * 0.45 + out).normalized(), r * 0.66, length * rnd.uniform(0.62, 0.9), depth - 1)
    grow(Vector((0, 0, -0.3)), Vector((rnd.gauss(0, .16), rnd.gauss(0, .16), 1)).normalized(), 0.42, 2.0, 3)
    crowns = [(t, rnd.uniform(0.7, 1.25)) for t in tips]
    for _ in range(count):
        c, r = rnd.choice(crowns)
        v = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0.15, 1))).normalized()
        q = c + Vector((v.x * r, v.y * r, v.z * r * 0.8)) * (rnd.random() ** 0.35)
        n = (v + Vector((rnd.gauss(0, .55), rnd.gauss(0, .55), rnd.gauss(.35, .55)))).normalized()
        s = n.cross(Vector((rnd.random(), rnd.random(), rnd.random()))).normalized()
        t = n.cross(s)
        l, w = leaf * rnd.uniform(0.7, 1.5), leaf * rnd.uniform(0.4, 0.75)
        b = len(verts)
        verts += [q - s * l, q + t * w, q + s * l, q - t * w]
        faces.append([b, b + 1, b + 2, b + 3])
        mats.append(1)
    return add(f'Tree{seed}', mesh(f'Tree{seed}', verts, faces, face_mats=mats), [bark, leaves])


def grove():
    rnd = random.Random(29)
    bark, leaves = mat_bark(), mat_leaves()
    kinds = [tree(40 + i, bark, leaves) for i in range(5)]
    pts = [[] for _ in kinds]
    # Hand-placed trees that frame the picture, then a loose belt further away.
    placed = [(-27, 30, 1.15), (-15.5, 52, 1.0), (21, 38, 1.1), (33, 50, 1.2), (12, 74, 1.05), (-40, 66, 1.2), (-6, 88, 1.0), (44, 74, 1.15), (26, 96, 1.1), (-24, 92, 1.05)]
    for i, (x, y, s) in enumerate(placed):
        pts[i % 5].append((x, y, height(x, y), rnd.random() * math.tau, s))
    for _ in range(620):
        y = 100 + 380 * rnd.random() ** 0.75
        x = rnd.uniform(-1, 1) * (40 + y * 0.72)
        if noise.noise(Vector((x * 0.013, y * 0.013, 5.0))) < -0.12:
            continue
        pts[rnd.randrange(5)].append((x, y, height(x, min(y, 420)), rnd.random() * math.tau, rnd.uniform(0.85, 1.35)))
    for i, p in enumerate(pts):
        scatter(kinds[i], p, f'Grove{i}')


def hills():
    for k, (dist, tall, seed) in enumerate(((620, 26, 1.0), (980, 58, 7.0), (1600, 112, 13.0))):
        m = N(f'Hill{k}')
        co = m.n('TexCoord').outputs['Object']
        n = m.n('TexNoise', {'Vector': co, 'Scale': 0.05, 'Detail': 6}).outputs['Fac']
        col = m.ramp(n, [(0.40, '#26351f'), (0.62, '#6d6b3f')])
        mat = m.finish(haze(m, m.n('BsdfDiffuse', {'Color': col}).outputs[0]))
        verts, faces = [], []
        W = 260
        for i in range(W):
            x = (i / (W - 1) - 0.5) * dist * 2.6
            h = tall * (0.45 + 0.55 * noise.noise(Vector((x / dist * 2.7, seed, 0)))) + tall * 0.10 * noise.noise(Vector((x / dist * 14, seed, 2)))
            h += tall * 0.03 * noise.noise(Vector((x / dist * 90, seed, 4)))
            verts += [(x, dist, -6), (x, dist + tall * 2.4, max(2, h))]
        faces = [[i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1] for i in range(W - 1)]
        add(f'Hill{k}', mesh(f'Hill{k}', verts, faces, smooth=True), mat)


# --------------------------------------------------------------------------- light
def sun_light(elevation, color, energy, angle=0.9):
    d = bpy.data.lights.new('Sun', 'SUN')
    d.color = color
    d.energy = energy
    d.angle = math.radians(angle)
    o = add('Sun', d)
    # Azimuth is measured from the dome towards the camera (-y), positive to the right.
    to = Vector((math.sin(SUN_AZIMUTH) * math.cos(elevation), -math.cos(SUN_AZIMUTH) * math.cos(elevation), math.sin(elevation)))
    o.rotation_euler = to.to_track_quat('Z', 'Y').to_euler()
    return o


def sky(stops, strength, glow=None):
    """A painted evening sky: colour by height, warmer towards the sun."""
    w = bpy.data.worlds.new('Sky')
    bpy.context.scene.world = w
    w.use_nodes = True
    t = w.node_tree
    t.nodes.clear()
    m = N.__new__(N)
    m.t = t
    out = t.nodes.new('ShaderNodeOutputWorld')
    d = m.n('TexCoord').outputs['Generated']
    z = m.n('SeparateXYZ', {'Vector': d}).outputs[2]
    f = m.math('POWER', m.math('MAXIMUM', z, 0.0), 0.5)
    col = m.ramp(f, stops)
    if glow:
        to = Vector((math.sin(SUN_AZIMUTH), -math.cos(SUN_AZIMUTH), 0.02)).normalized()
        dot = m.n('VectorMath', {0: d, 1: to}, operation='DOT_PRODUCT').outputs['Value']
        g = m.math('POWER', m.math('MAXIMUM', m.math('ADD', m.math('MULTIPLY', dot, 0.5), 0.5), 0.0), glow['tight'])
        g = m.math('MULTIPLY', g, m.math('EXPONENT', m.math('MULTIPLY', m.math('MAXIMUM', z, 0.0), -glow['fall'])))
        col = m.mix(m.math('MULTIPLY', g, glow['amount']), col, hexc(glow['color']))
    cl = m.n('TexNoise', {'Vector': m.n('Mapping', {'Vector': d, 'Scale': (1.1, 1.1, 9)}).outputs[0], 'Scale': 1.6, 'Detail': 7, 'Roughness': 0.56, 'Distortion': 0.4}).outputs['Fac']
    band = m.math('MULTIPLY', m.math('SMOOTH_MIN', m.math('MAXIMUM', m.math('MULTIPLY', m.math('SUBTRACT', cl, 0.53), 3.2), 0.0), 1.0, 0.2), m.math('MINIMUM', m.math('MULTIPLY', m.math('MAXIMUM', z, 0.0), 9), 1.0))
    col = m.mix(m.math('MULTIPLY', band, (glow or {}).get('clouds', 0.3)), col, hexc((glow or {}).get('cloud', '#e8b98a')))
    bg = m.n('Background', {'Color': col, 'Strength': strength})
    t.links.new(bg.outputs[0], out.inputs['Surface'])


def light(kind):
    s = bpy.context.scene
    s['night'] = 0 if kind == 'day' else 1
    if kind == 'day':     # last hour of sun
        s['haze'] = hexc('#d3b193')
        sky([(0.0, '#efc096'), (0.17, '#e3c3a6'), (0.36, '#b5bfb8'), (0.62, '#87a5a9'), (1.0, '#3f6a78')], 1.0,
            {'color': '#ffc27a', 'tight': 5.0, 'fall': 5.0, 'amount': 0.85, 'clouds': 0.35, 'cloud': '#f0c39a'})
        sun_light(math.radians(11), (1.0, 0.66, 0.38), 7.5)
        s.view_settings.exposure = 0.55
    else:                 # blue hour, lamps on
        s['haze'] = hexc('#5d6f7c')
        sky([(0.0, '#d79a72'), (0.07, '#b9968a'), (0.20, '#6f8b99'), (0.46, '#35607a'), (1.0, '#16364c')], 0.62,
            {'color': '#f08a4a', 'tight': 4.0, 'fall': 9.0, 'amount': 0.9, 'clouds': 0.3, 'cloud': '#a98484'})
        s.view_settings.exposure = 1.25


# --------------------------------------------------------------------------- camera (keep in step with src/lib/dome/plate.ts)
REF = {'target': 0.5, 'elevation': 2.0, 'distance': 7.0, 'fov': 40.0, 'x': 0.68, 'y': 0.5}


def camera():
    c = bpy.data.cameras.new('Camera')
    o = add('Camera', c)
    el = math.radians(REF['elevation'])
    t = Vector((0, 0, REF['target'] * R))
    o.location = t + Vector((0, -math.cos(el), math.sin(el))) * REF['distance'] * R
    o.rotation_euler = (t - o.location).to_track_quat('-Z', 'Y').to_euler()
    c.angle = math.radians(REF['fov'])
    c.shift_x = 0.5 - REF['x']
    c.shift_y = REF['y'] - 0.5
    c.clip_end = 4000
    c.dof.use_dof = True
    c.dof.focus_distance = (REF['distance'] - 0.55) * R
    c.dof.aperture_fstop = 2.2
    bpy.context.scene.camera = o
    return o
