"""The two photos that are not taken from the meadow: inside a D'OME 6, and a joint of the structure close up.

The room follows the example plan of the D'OME 6 (src/lib/plans.ts) at real sizes. Its coordinates are the plan's:
x to the right, y away from the door, origin in the middle of the floor, metres.
"""
import math, random
import bpy
from mathutils import Matrix, Vector, noise
import scene as S

A = S.DOOR_AZIMUTH


# --------------------------------------------------------------------------- shapes
def flat(verts, faces, uvs, tint=1.0):
    return S.mesh('Part', verts, faces, uvs, {'tint': [tint] * len(verts), 'part': [0] * len(verts)})


def soften(o, width, segments=2, smooth=False):
    w = o.modifiers.new('weld', 'WELD')
    w.merge_threshold = 1e-5
    b = o.modifiers.new('bevel', 'BEVEL')
    b.width, b.segments = width, segments
    b.limit_method = 'ANGLE'
    if smooth:
        o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    return o


def slab(name, outline, z0, z1, mat, frame, grain=0.0, bevel=0.004, tint=1.0):
    """A board of any outline; the grain runs at `grain` radians."""
    c, s = math.cos(grain), math.sin(grain)
    uv = lambda x, y: (x * c + y * s + tint * 5, y * c - x * s + tint * 3)
    n = len(outline)
    verts, uvs = [], []
    for z in (z1, z0):
        verts += [Vector((x, y, z)) for x, y in outline]
        uvs += [uv(x, y) for x, y in outline]
    faces = [list(range(n)), list(range(2 * n - 1, n - 1, -1))]
    for i in range(n):
        j = (i + 1) % n
        b = len(verts)
        (x0, y0), (x1, y1) = outline[i], outline[j]
        verts += [Vector((x0, y0, z0)), Vector((x1, y1, z0)), Vector((x1, y1, z1)), Vector((x0, y0, z1))]
        uvs += [uv(x0, y0), uv(x1, y1), (uv(x1, y1)[0], uv(x1, y1)[1] + z1 - z0), (uv(x0, y0)[0], uv(x0, y0)[1] + z1 - z0)]
        faces.append([b, b + 1, b + 2, b + 3])
    o = S.add(name, flat(verts, faces, uvs, tint), mat, parent=frame)
    return soften(o, bevel) if bevel else o


def circle(x, y, r, n=72):
    return [(x + math.cos(i / n * math.tau) * r, y + math.sin(i / n * math.tau) * r) for i in range(n)]


def rounded(x, y, w, d, r, turn=0.0, n=7):
    """A rectangle with round corners, centred on (x, y)."""
    pts = []
    for cx, cy, a0 in ((w / 2 - r, d / 2 - r, 0), (-w / 2 + r, d / 2 - r, 90), (-w / 2 + r, -d / 2 + r, 180), (w / 2 - r, -d / 2 + r, 270)):
        for i in range(n):
            t = math.radians(a0 + 90 * i / (n - 1))
            px, py = cx + math.cos(t) * r, cy + math.sin(t) * r
            pts.append((x + px * math.cos(turn) - py * math.sin(turn), y + px * math.sin(turn) + py * math.cos(turn)))
    return pts


def rod(name, a, b, r0, r1, mat, frame, tint=1.0, sides=20):
    """A turned leg from a to b."""
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    s = d.cross(Vector((0.31, 0.57, 0.76))).normalized()
    t = d.cross(s)
    L = (b - a).length
    verts, uvs, faces = [], [], []
    for p, r, u in ((a, r0, 0), (b, r1, L)):
        for k in range(sides):
            w = k / sides * math.tau
            verts.append(p + (s * math.cos(w) + t * math.sin(w)) * r)
            uvs.append((u + tint * 5, w * r0 + tint * 2))
    for k in range(sides):
        faces.append([k, (k + 1) % sides, sides + (k + 1) % sides, sides + k])
    faces += [list(range(sides))[::-1], list(range(sides, 2 * sides))]
    o = S.add(name, flat(verts, faces, uvs, tint), mat, parent=frame)
    for p in o.data.polygons:
        p.use_smooth = len(p.vertices) == 4
    return o


def lathe(name, profile, at, mat, frame, sides=64):
    """A body of revolution: profile as (radius, height) pairs."""
    verts, faces, uvs = [], [], []
    for r, z in profile:
        for k in range(sides):
            w = k / sides * math.tau
            verts.append(Vector((at[0] + math.cos(w) * r, at[1] + math.sin(w) * r, at[2] + z)))
            uvs.append((k / sides, z))
    for i in range(len(profile) - 1):
        for k in range(sides):
            j = (k + 1) % sides
            faces.append([i * sides + k, i * sides + j, (i + 1) * sides + j, (i + 1) * sides + k])
    o = S.add(name, S.mesh(name, verts, faces, uvs, {'tint': [1] * len(verts), 'part': [0] * len(verts)}, smooth=True), mat, parent=frame)
    return o


def pipe(name, points, r, mat, frame):
    c = bpy.data.curves.new(name, 'CURVE')
    c.dimensions = '3D'
    c.bevel_depth = r
    c.bevel_resolution = 6
    s = c.splines.new('POLY')
    s.points.add(len(points) - 1)
    for p, q in zip(s.points, points):
        p.co = (*q, 1)
    s.use_smooth = True
    return S.add(name, c, mat, parent=frame)


def field(name, x0, x1, y0, y1, nx, ny, height, mat, frame, turn=0.0, at=(0, 0)):
    """Cloth lying on something: a grid lifted to height(x, y)."""
    c, s = math.cos(turn), math.sin(turn)
    verts, uvs, faces = [], [], []
    for j in range(ny + 1):
        for i in range(nx + 1):
            x, y = x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny
            verts.append(Vector((at[0] + x * c - y * s, at[1] + x * s + y * c, height(x, y))))
            uvs.append((x, y))
    W = nx + 1
    faces = [[j * W + i, j * W + i + 1, (j + 1) * W + i + 1, (j + 1) * W + i] for j in range(ny) for i in range(nx)]
    return S.add(name, S.mesh(name, verts, faces, uvs, {'tint': [1] * len(verts)}, smooth=True), mat, parent=frame)


def cushion(name, at, w, d, h, mat, frame, turn=0.0, tilt=0.0, seed=1):
    """A filled cushion: fat in the middle, thin and slightly drawn in at its seams."""
    n = 26
    verts, faces, uvs = [], [], []
    for side in (1, -1):
        for j in range(n + 1):
            for i in range(n + 1):
                u, v = i / n * 2 - 1, j / n * 2 - 1
                fat = (1 - abs(u) ** 2.6) ** 0.5 * (1 - abs(v) ** 2.6) ** 0.5
                pinch = 1 - 0.06 * (1 - abs(u)) ** 0.7 * (abs(v) > 0.9) - 0.06 * (1 - abs(v)) ** 0.7 * (abs(u) > 0.9)
                crease = noise.noise(Vector((u * 2.1 + seed, v * 2.1, side * 3.0))) * 0.12
                verts.append(Vector((u * w / 2 * pinch, v * d / 2 * pinch, side * h / 2 * fat * (1 + crease))))
                uvs.append((u * w / 2, v * d / 2))
    W = n + 1
    for k in (0, 1):
        o = k * W * W
        for j in range(n):
            for i in range(n):
                q = [o + j * W + i, o + j * W + i + 1, o + (j + 1) * W + i + 1, o + (j + 1) * W + i]
                faces.append(q if k == 0 else q[::-1])
    o = S.add(name, S.mesh(name, verts, faces, uvs, {'tint': [1] * len(verts)}, smooth=True), mat, parent=frame)
    w_ = o.modifiers.new('weld', 'WELD')
    w_.merge_threshold = 1e-4
    o.location = at
    o.rotation_euler = (tilt, 0, turn)
    return o


# --------------------------------------------------------------------------- materials
def mat_cloth(name, color, dark, weave=420, rough=0.95, bump=0.25, sheen=0.25):
    m = S.N(name)
    co = m.n('TexCoord').outputs['UV']
    x = m.n('TexWave', {'Vector': co, 'Scale': weave / 6.283, 'Distortion': 1.2, 'Detail': 1.0}, bands_direction='X').outputs['Fac']
    y = m.n('TexWave', {'Vector': co, 'Scale': weave / 6.283, 'Distortion': 1.2, 'Detail': 1.0}, bands_direction='Y').outputs['Fac']
    f = m.math('MULTIPLY', m.math('ADD', x, y), 0.5)
    big = m.n('TexNoise', {'Vector': co, 'Scale': 4.0, 'Detail': 4}).outputs['Fac']
    col = m.ramp(m.math('ADD', m.math('MULTIPLY', f, 0.55), m.math('MULTIPLY', big, 0.45)), [(0.25, dark), (0.7, color)])
    b = m.n('Bump', {'Height': f, 'Strength': bump, 'Distance': 0.002})
    return m.finish(m.n('BsdfPrincipled', {'Base Color': col, 'Roughness': rough, 'Normal': b.outputs[0], 'Specular IOR Level': 0.2, 'Sheen Weight': sheen}))


def mat_rug():
    m = S.N('Jute')
    co = m.n('TexCoord').outputs['Object']
    sep = m.n('SeparateXYZ', {'Vector': co})
    r = m.math('SQRT', m.math('ADD', m.math('POWER', sep.outputs[0], 2), m.math('POWER', sep.outputs[1], 2)))
    ring = m.math('SINE', m.math('MULTIPLY', r, 105))
    n = m.n('TexNoise', {'Vector': co, 'Scale': 60, 'Detail': 4}).outputs['Fac']
    f = m.math('ADD', m.math('MULTIPLY', ring, 0.22), n)
    col = m.ramp(f, [(0.15, '#a68d5f'), (0.5, '#ccb688'), (0.85, '#e4d3ae')])
    b = m.n('Bump', {'Height': f, 'Strength': 0.6, 'Distance': 0.005})
    return m.finish(m.n('BsdfPrincipled', {'Base Color': col, 'Roughness': 0.95, 'Normal': b.outputs[0], 'Specular IOR Level': 0.1}))


def mat_window():
    """Clear glass. A photographer balances the light outside with the light inside; here the glass does it."""
    m = S.N('Window')
    eye = m.n('LightPath').outputs['Is Camera Ray']
    clear = m.n('BsdfTransparent', {'Color': m.mix(eye, (0.97, 0.985, 0.98, 1), (0.74, 0.76, 0.76, 1))})
    gloss = m.n('BsdfGlossy', {'Color': (1, 1, 1, 1), 'Roughness': 0.01})
    f = m.math('MULTIPLY', m.n('Fresnel', {'IOR': 1.45}).outputs[0], m.math('SUBTRACT', 1, m.n('NewGeometry').outputs['Backfacing']))
    mx = m.n('MixShader')
    m.set(mx.inputs[0], m.math('MINIMUM', f, 0.6))
    m.set(mx.inputs[1], clear)
    m.set(mx.inputs[2], gloss)
    return m.finish(mx)


def doorway(mat):
    """Leaves out whatever stands in the doorway: the porch has its own sides."""
    t = mat.node_tree
    m = S.N.__new__(S.N)
    m.t, m.mat = t, mat
    out = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL')
    was = out.inputs['Surface'].links[0].from_socket
    p = m.n('SeparateXYZ', {'Vector': m.n('NewGeometry').outputs['Position']})
    x, y, z = p.outputs[0], p.outputs[1], p.outputs[2]
    side = m.math('ADD', m.math('MULTIPLY', x, math.cos(A)), m.math('MULTIPLY', y, math.sin(A)))
    away = m.math('SUBTRACT', m.math('MULTIPLY', x, math.sin(A)), m.math('MULTIPLY', y, math.cos(A)))
    f = m.math('MULTIPLY', m.math('LESS_THAN', m.math('ABSOLUTE', side), 0.515), m.math('MULTIPLY', m.math('LESS_THAN', z, 2.145), m.math('GREATER_THAN', away, 1.8)))
    mx = m.n('MixShader')
    m.set(mx.inputs[0], f)
    m.set(mx.inputs[1], was)
    m.set(mx.inputs[2], m.n('BsdfTransparent').outputs[0])
    t.links.new(mx.outputs[0], out.inputs['Surface'])
    return mat


# --------------------------------------------------------------------------- furniture
def floor(e, mat):
    rnd = random.Random(12)
    w, r = 0.148, 3.02
    x = -r
    while x < r:
        a, b = x + 0.0012, min(x + w - 0.0012, r)
        top = lambda q: math.sqrt(max(r * r - q * q, 0))
        y = -r + rnd.uniform(-1.5, 0)
        while y < r:
            L = rnd.uniform(1.1, 2.3)
            y0, y1 = y + 0.0008, y + L - 0.0008
            pts = [(a, max(y0, -top(a))), (b, max(y0, -top(b))), (b, min(y1, top(b))), (a, min(y1, top(a)))]
            if pts[2][1] > pts[1][1] + 0.01 and pts[3][1] > pts[0][1] + 0.01:
                slab('Board', pts, 0.0, 0.014, mat, e, grain=math.pi / 2, bevel=0.0012, tint=rnd.uniform(0.86, 1.1))
            y += L
        x += w


def chair(e, x, y, turn, wood, seat):
    f = bpy.data.objects.new('Chair', None)
    bpy.context.scene.collection.objects.link(f)
    f.parent = e
    f.location = (x, y, 0.014)
    f.rotation_euler = (0, 0, turn)        # the seat faces -y
    t = 0.92 + random.Random(int((x + 9) * 100)).random() * 0.16
    slab('Seat', rounded(0, 0, 0.43, 0.41, 0.09), 0.435, 0.458, wood, f, bevel=0.007, tint=t)
    cushion('Pad', (0, -0.005, 0.470), 0.39, 0.37, 0.05, seat, f, seed=x)
    for sx in (-1, 1):
        rod('Leg', (sx * 0.165, -0.15, 0.44), (sx * 0.205, -0.195, 0), 0.017, 0.011, wood, f, tint=t)
        rod('Post', (sx * 0.19, 0.225, 0), (sx * 0.172, 0.165, 0.45), 0.012, 0.017, wood, f, tint=t)
        rod('Post', (sx * 0.172, 0.165, 0.45), (sx * 0.182, 0.235, 0.79), 0.017, 0.011, wood, f, tint=t)
        rod('Rail', (sx * 0.185, -0.172, 0.24), (sx * 0.181, 0.196, 0.24), 0.008, 0.008, wood, f, tint=t, sides=12)
    # A bent slat to lean on
    n, half = 14, 0.205
    verts, uvs, faces = [], [], []
    for i in range(n + 1):
        u = i / n * 2 - 1
        cx, cy = u * half, 0.232 + 0.045 * (1 - u * u)
        for (dy, z) in ((0, 0.70), (0.013, 0.70), (0.013 + 0.012, 0.795), (0.012, 0.795)):
            verts.append(Vector((cx, cy + dy, z)))
            uvs.append((u * half + 3 * t, z + dy))
    for i in range(n):
        for k in range(4):
            a, b = i * 4 + k, i * 4 + (k + 1) % 4
            faces.append([a, a + 4, b + 4, b])
    faces += [[0, 1, 2, 3], [n * 4 + 3, n * 4 + 2, n * 4 + 1, n * 4]]
    soften(S.add('Back', flat(verts, faces, uvs, t), wood, parent=f), 0.004)


def olive(e, x, y, pot):
    """A young olive tree in a pot."""
    rnd = random.Random(31)
    bark = S.mat_timber('Olive bark', '#8f8474', '#6e6456', '#4b443a', rough=0.9, knots=False)
    leaf = S.N('Olive leaf')
    col = leaf.ramp(leaf.n('NewGeometry').outputs['Random Per Island'], [(0, '#4d5a3a'), (0.6, '#74805a'), (1, '#a3a985')])
    a = leaf.n('BsdfPrincipled', {'Base Color': col, 'Roughness': 0.5, 'Specular IOR Level': 0.35})
    b = leaf.n('BsdfTranslucent', {'Color': col})
    mx = leaf.n('MixShader', {0: 0.3})
    leaf.set(mx.inputs[1], a)
    leaf.set(mx.inputs[2], b)
    leaf = leaf.finish(mx)
    lathe('Pot', [(0.0, 0.0), (0.13, 0.0), (0.16, 0.06), (0.19, 0.30), (0.2, 0.33), (0.185, 0.335), (0.175, 0.30), (0.0, 0.29)], (x, y, 0.014), pot, e)
    verts, faces = [], []

    def twig(p, d, L, r, depth):
        steps = 5
        for _ in range(steps):
            q = p + d * (L / steps)
            rod('Twig', p, q, r, r * 0.9, bark, e, sides=8)
            r *= 0.9
            if depth <= 1:
                for _ in range(9 if depth == 0 else 4):
                    s = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0.2, 0.8))).normalized()
                    along = (d * 0.7 + s).normalized()
                    wide = along.cross(Vector((rnd.random(), rnd.random(), rnd.random()))).normalized()
                    l, w, o = rnd.uniform(0.035, 0.06), rnd.uniform(0.005, 0.009), p.lerp(q, rnd.random())
                    i = len(verts)
                    verts.extend([o, o + along * l * 0.5 + wide * w, o + along * l, o + along * l * 0.5 - wide * w])
                    faces.append([i, i + 1, i + 2, i + 3])
            p = q
            d = (d + Vector((rnd.gauss(0, .16), rnd.gauss(0, .16), rnd.gauss(.05, .1)))).normalized()
        if depth:
            for k in range(3):
                t = rnd.random() * math.tau
                twig(p, (d * 0.7 + Vector((math.cos(t), math.sin(t), rnd.uniform(0.1, 0.9))) * 0.75).normalized(), L * rnd.uniform(0.55, 0.8), r * 0.72, depth - 1)
    twig(Vector((x, y, 0.30)), Vector((0.05, 0.02, 1)).normalized(), 0.62, 0.016, 3)
    S.add('Olive leaves', S.mesh('Olive leaves', verts, faces), leaf, parent=e)


def room(tree=True):
    e = bpy.data.objects.new('Room', None)
    bpy.context.scene.collection.objects.link(e)
    e.rotation_euler = (0, 0, A)
    rnd = random.Random(7)
    oak = S.mat_timber('Oak', '#dcb98a', '#c69d6c', '#a37a4c', rough=0.42, scale=0.8, bump=0.12)
    birch = S.mat_timber('Birch', '#ecd2a8', '#dcbd8e', '#c49f6c', rough=0.45, scale=0.8, bump=0.1, knots=False)
    ochre = mat_cloth('Ochre wool', '#d49a2a', '#a8741a', weave=260, bump=0.5)
    green = mat_cloth('Green wool', '#2e5446', '#1e3d34', weave=260, bump=0.5)
    oat = mat_cloth('Oat', '#d8ccb6', '#b8a98f', weave=300, bump=0.4)
    paint = S.mat_simple('Pine green paint', '#3c6656', 0.5)
    chalk = S.mat_simple('Chalk', '#ece7dc', 0.85)
    white = S.mat_simple('Glaze', '#f1ece1', 0.28)
    clay = S.mat_simple('Clay', '#b9784f', 0.8)
    steel = S.mat_simple('Steel', '#b9bdbe', 0.28, Metallic=1.0)
    black = S.mat_simple('Black steel', '#1d2122', 0.45, Metallic=0.6)
    slate = S.mat_simple('Hob', '#0d0f10', 0.08)
    lemon = S.mat_simple('Lemon', '#e0b02c', 0.45)
    glow = S.mat_glow('Bulb', '#ffd9a6', 14)

    floor(e, oak)
    # ---- the table for four, a rug under it, a lamp over it
    tx, ty = -0.5, -0.95
    rug = slab('Rug', circle(0, 0, 1.18, 120), 0, 0.012, mat_rug(), e, bevel=0.005)
    rug.location = (tx, ty, 0.0145)
    slab('Table', circle(tx, ty, 0.54, 120), 0.722, 0.75, birch, e, grain=0.5, bevel=0.009, tint=0.98)
    for k in range(4):
        t = math.radians(45 + 90 * k)
        rod('Table leg', (tx + math.cos(t) * 0.27, ty + math.sin(t) * 0.27, 0.724), (tx + math.cos(t) * 0.40, ty + math.sin(t) * 0.40, 0.026), 0.027, 0.017, birch, e)
    for dx, dy, turn in ((0.02, 0.76, 0.06), (0.05, -0.74, math.pi - 0.1), (-0.78, 0.02, math.pi / 2 + 0.05), (0.86, -0.1, -math.pi / 2 - 0.28)):
        chair(e, tx + dx, ty + dy, turn, birch, oat)
    lathe('Vase', [(0, 0), (0.045, 0), (0.062, 0.05), (0.058, 0.12), (0.03, 0.18), (0.034, 0.2), (0.028, 0.2), (0.024, 0.18), (0, 0.17)], (tx - 0.1, ty + 0.08, 0.75), chalk, e)
    dry = S.mat_simple('Dry grass', '#cfae6c', 0.9)
    for _ in range(26):
        t, l = rnd.random() * math.tau, rnd.uniform(0.02, 0.15)
        top = Vector((tx - 0.1 + math.cos(t) * l, ty + 0.08 + math.sin(t) * l, rnd.uniform(1.12, 1.34)))
        pipe('Stem', [(tx - 0.1, ty + 0.08, 0.93), tuple(Vector((tx - 0.1, ty + 0.08, 0.93)).lerp(top, 0.6) + Vector((0, 0, 0.03))), tuple(top)], 0.0011, dry, e)
        ear = S.ball('Ear', top, 0.009, dry, e, scale=(0.7, 0.7, 3.0))
        ear.rotation_euler = (rnd.uniform(-.4, .4), rnd.uniform(-.4, .4), 0)
    for cx, cy in ((0.24, 0.16), (0.12, -0.27)):
        lathe('Cup', [(0, 0), (0.028, 0), (0.036, 0.02), (0.038, 0.075), (0.035, 0.075), (0.033, 0.02), (0, 0.012)], (tx + cx, ty + cy, 0.75), white, e)
    # The lamp hangs from the joint above.
    lx, ly = tx + 0.02, ty + 0.02
    pipe('Cord', [(lx, ly, 3.3), (lx, ly, 1.93)], 0.0028, black, e)
    lathe('Shade', [(0.0, 0.235), (0.025, 0.235), (0.03, 0.2), (0.09, 0.185), (0.17, 0.125), (0.215, 0.02), (0.22, 0.0), (0.212, 0.0), (0.205, 0.022), (0.16, 0.118), (0.085, 0.175), (0.0, 0.18)], (lx, ly, 1.70), S.mat_simple('Ochre enamel', '#d49a2a', 0.35), e)
    S.ball('Bulb', (lx, ly, 1.79), 0.042, glow, e)

    # ---- the kitchen along the wall
    x0, x1, y0, y1 = -2.56, -1.96, -1.13, 0.62
    S.box('Plinth', (x0, x1 - 0.05), (y0 + 0.01, y1 - 0.01), (0.014, 0.1), black, e, bevel=0.002)
    S.box('Carcass', (x0, x1 - 0.021), (y0, y1), (0.1, 0.862), paint, e, bevel=0.002)
    n = 3
    for k in range(n):
        a, b = y0 + (y1 - y0) * k / n + 0.0018, y0 + (y1 - y0) * (k + 1) / n - 0.0018
        if k == 1:
            for z0, z1 in ((0.104, 0.352), (0.356, 0.604), (0.608, 0.842)):
                S.box('Drawer', (x1 - 0.02, x1), (a, b), (z0, z1), paint, e, bevel=0.0025)
                S.box('Pull', (x1, x1 + 0.018), ((a + b) / 2 - 0.06, (a + b) / 2 + 0.06), (z1 - 0.045, z1 - 0.037), black, e, bevel=0.002)
        else:
            S.box('Door', (x1 - 0.02, x1), (a, b), (0.104, 0.842), paint, e, bevel=0.0025)
            S.box('Pull', (x1, x1 + 0.018), ((a + b) / 2 - 0.06, (a + b) / 2 + 0.06), (0.795, 0.803), black, e, bevel=0.002)
    S.box('Worktop', (x0, x1 + 0.018), (y0 - 0.012, y1 + 0.012), (0.862, 0.895), birch, e, bevel=0.004, tint=1.02, along='y')
    slab('Sink', rounded(-2.26, 0.27, 0.40, 0.46, 0.05), 0.8945, 0.8985, steel, e, bevel=0.0015)
    slab('Basin', rounded(-2.26, 0.27, 0.35, 0.41, 0.05), 0.8983, 0.899, S.mat_simple('Basin', '#4a4e50', 0.35, Metallic=0.9), e, bevel=0)
    pipe('Tap', [(-2.49, 0.27, 0.895), (-2.49, 0.27, 1.13), (-2.485, 0.27, 1.17), (-2.46, 0.27, 1.195), (-2.42, 0.27, 1.2), (-2.33, 0.27, 1.2), (-2.305, 0.27, 1.19), (-2.3, 0.27, 1.165)], 0.0105, black, e)
    slab('Hob', rounded(-2.25, -0.56, 0.46, 0.52, 0.015), 0.895, 0.9, slate, e, bevel=0.001)
    lathe('Kettle', [(0, 0), (0.088, 0), (0.1, 0.02), (0.096, 0.09), (0.06, 0.14), (0.03, 0.15), (0.03, 0.158), (0.012, 0.162), (0.012, 0.178), (0, 0.18)], (-2.3, -0.68, 0.9), white, e)
    pipe('Handle', [(-2.3, -0.76, 1.03), (-2.3, -0.745, 1.11), (-2.3, -0.68, 1.135), (-2.3, -0.615, 1.11), (-2.3, -0.6, 1.03)], 0.006, black, e)
    pipe('Spout', [(-2.23, -0.62, 0.95), (-2.17, -0.57, 1.0), (-2.15, -0.553, 1.03)], 0.012, white, e)
    lathe('Bowl', [(0, 0), (0.05, 0), (0.06, 0.008), (0.115, 0.055), (0.135, 0.085), (0.13, 0.086), (0.108, 0.058), (0.055, 0.016), (0, 0.014)], (-2.2, -0.12, 0.895), white, e)
    for dx, dy, dz in ((-0.05, 0.0, 0.05), (0.035, 0.04, 0.052), (0.03, -0.05, 0.05), (-0.01, 0.01, 0.095)):
        o = S.ball('Lemon', (-2.2 + dx, -0.12 + dy, 0.895 + dz), 0.031, lemon, e, scale=(1.25, 1, 1))
        o.rotation_euler = (0, rnd.uniform(-.5, .5), rnd.random() * 3)
    for k, (h, r) in enumerate(((0.2, 0.05), (0.15, 0.045), (0.11, 0.042))):
        jy = -0.98 + k * 0.115
        lathe('Jar', [(0, 0), (r, 0), (r, h * 0.86), (r * 0.8, h * 0.93), (0, h * 0.93)], (-2.44, jy, 0.895), chalk if k != 1 else clay, e)
        lathe('Lid', [(0, 0), (r * 0.86, 0), (r * 0.86, 0.018), (0, 0.018)], (-2.44, jy, 0.895 + h * 0.93), birch, e)
    slab('Cutting board', rounded(0, 0, 0.26, 0.4, 0.05), 0, 0.018, oak, e, grain=math.pi / 2, bevel=0.004).matrix_local = Matrix.Translation((-2.47, -0.02, 1.09)) @ Matrix.Rotation(math.radians(-12), 4, 'Y') @ Matrix.Rotation(math.radians(90), 4, 'Y') @ Matrix.Rotation(math.radians(90), 4, 'Z')

    # ---- the sofa under the window by the door
    f = bpy.data.objects.new('Sofa', None)
    bpy.context.scene.collection.objects.link(f)
    f.parent = e
    f.location = (2.02, -0.98, 0.014)
    f.rotation_euler = (0, 0, math.radians(-114))              # its back is +y
    for sx in (-0.7, 0.7):
        for sy in (-0.32, 0.32):
            rod('Foot', (sx, sy, 0.15), (sx, sy, 0), 0.018, 0.013, birch, f)
    S.box('Seat base', (-0.8, 0.8), (-0.4, 0.4), (0.14, 0.27), oat, f, bevel=0.03)
    S.box('Arm', (-0.8, -0.66), (-0.4, 0.4), (0.2, 0.58), oat, f, bevel=0.045)
    S.box('Arm', (0.66, 0.8), (-0.4, 0.4), (0.2, 0.58), oat, f, bevel=0.045)
    S.box('Back', (-0.78, 0.78), (0.22, 0.4), (0.2, 0.74), oat, f, bevel=0.06)
    for k, sx in enumerate((-0.33, 0.33)):
        cushion('Seat cushion', (sx, -0.09, 0.355), 0.665, 0.64, 0.24, oat, f, seed=3 + k)
        cushion('Back cushion', (sx, 0.17, 0.60), 0.64, 0.44, 0.24, oat, f, tilt=math.radians(74), seed=6 + k)
    cushion('Cushion', (-0.44, 0.0, 0.60), 0.44, 0.44, 0.2, green, f, turn=0.3, tilt=math.radians(66), seed=11)
    cushion('Cushion', (0.40, 0.02, 0.58), 0.40, 0.40, 0.19, ochre, f, turn=-0.25, tilt=math.radians(64), seed=12)

    if tree:
        olive(e, 0.98, -2.22, clay)
    # Boots by the door, a basket
    lathe('Basket', [(0, 0), (0.15, 0), (0.18, 0.12), (0.185, 0.3), (0.175, 0.3), (0.17, 0.12), (0, 0.02)], (-0.86, -2.32, 0.014), S.mat_simple('Willow', '#b48a55', 0.85), e)
    return e


def sight(eye, target, hfov, aspect):
    """The camera, in the plan's coordinates."""
    c = bpy.data.cameras.new('Camera')
    o = S.add('Camera', c)
    turn = Matrix.Rotation(A, 4, 'Z')
    p, t = turn @ Vector(eye), turn @ Vector(target)
    o.location = p
    o.rotation_euler = (t - p).to_track_quat('-Z', 'Y').to_euler()
    c.sensor_fit = 'HORIZONTAL'
    c.angle = math.radians(hfov)
    c.clip_start = 0.02
    c.clip_end = 4000
    bpy.context.scene.camera = o
    return o


def inside(pieces):
    """An afternoon in the furnished dome, seen from the bed towards the door."""
    s = bpy.context.scene
    s['night'] = 0
    s['haze'] = S.hexc('#dcc7ab')
    S.sky([(0.0, '#f0d5b0'), (0.17, '#dfd3bd'), (0.36, '#b9cbcb'), (0.62, '#8fb0b8'), (1.0, '#4d7f92')], 1.15,
          {'color': '#ffd9a0', 'tight': 5.0, 'fall': 4.0, 'amount': 0.6, 'clouds': 0.3, 'cloud': '#f4e4cc'})
    S.sun_light(math.radians(31), (1.0, 0.82, 0.60), 15.0, angle=0.7)
    # The land, turned round so that the cork oaks stand beyond the door.
    before = set(bpy.data.objects)
    S.ground()
    S.meadow(-21.3)
    S.grove()
    S.hills()
    for o in set(bpy.data.objects) - before:
        if o.parent is None:
            o.rotation_euler.z += math.radians(162)
    S.deck()

    d = S.Dome(pieces)
    glass = S.windows(d)
    solid = lambda p: p['index'] not in glass
    pane = lambda p: p['index'] in glass
    m = S.house_mats()
    m['cedar'] = S.mat_timber('Porch lining', '#f0d8ae', '#e2c391', '#c99f6b', rough=0.55, scale=0.8, knots=False)
    m['trim'] = S.mat_timber('Porch trim', '#e2c08c', '#cfa670', '#a87d4c', rough=0.55, scale=0.8)
    m['door'] = S.mat_timber('Door, inside', '#4d7a68', '#436d5d', '#37594c', rough=0.5, knots=False)
    frames = d.frames()
    pine = doorway(frames.data.materials[0])
    for n in pine.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED' and n.inputs['Metallic'].default_value > 0.5:   # bolts: dull, or they mirror the sky
            n.inputs['Base Color'].default_value = (0.46, 0.46, 0.45, 1)
            n.inputs['Roughness'].default_value = 0.5
        if n.type == 'VALTORGB' and len(n.color_ramp.elements) == 3:
            for el, c in zip(n.color_ramp.elements, ('#bd8f58', '#dcb880', '#ebcf9f')):
                el.color = S.hexc(c)
    lining = doorway(S.mat_timber('Bright lining', '#f8ebcb', '#f0ddb4', '#dfc493', rough=0.55, scale=0.7, bump=0.1, knots=False))
    d.boards(solid, doorway(S.mat_osb()), 'OSB', lining)
    d.boards(pane, mat_window(), 'Panes')
    S.door(m)
    room()
    # What a photographer would bring: one large soft light behind the camera.
    l = bpy.data.lights.new('Fill', 'AREA')
    l.shape, l.size, l.energy, l.color = 'DISK', 2.2, 55, (1.0, 0.95, 0.88)
    fill = S.add('Fill', l)
    fill.location = Matrix.Rotation(A, 4, 'Z') @ Vector((1.35, 1.95, 2.25))
    fill.rotation_euler = (Matrix.Rotation(A, 4, 'Z') @ Vector((-0.6, -1.3, 0.7)) - fill.location).to_track_quat('-Z', 'Y').to_euler()
    fill.visible_camera = fill.visible_glossy = False
    s.view_settings.look = 'AgX - Medium High Contrast'
    s.view_settings.exposure = 1.5
    s.cycles.max_bounces = 12
    s.cycles.diffuse_bounces = 8
    s.cycles.sample_clamp_indirect = 8
    return sight((1.76, 1.66, 1.48), (-0.42, -2.35, 1.24), 85, 2.0)


EVENING = {'azimuth': 56, 'distance': 6.2, 'up': 1.8, 'aim': (-0.35, 1.5), 'hfov': 62}


def evening(pieces):
    """The closing picture: the last light behind the house, from close to the window beside the door."""
    s = bpy.context.scene
    S.light('night')
    turn = math.radians(EVENING['azimuth'])
    # The land, turned round so that the cork oaks stand behind the house again.
    before = set(bpy.data.objects)
    S.ground()
    S.meadow(-21.3, turn)
    S.grove()
    S.hills()
    for o in set(bpy.data.objects) - before:
        if o.parent is None:
            o.rotation_euler.z += turn
    S.deck()
    d = S.Dome(pieces)
    d.frames()
    S.skin(d, 'osb', shut=(2,))   # the next window, seen edge on, would read as a loose board against the sky
    room(tree=False)              # it would stand right in front of the lamp
    S.living(True, alone=False)
    in_room = Matrix.Rotation(A, 4, 'Z')
    for at, watts in (((-0.48, -0.93, 1.66), 60), ((-2.15, -0.2, 1.75), 26), ((1.5, -0.2, 1.5), 22), ((0.2, 0.3, 2.3), 18)):
        S.point(in_room @ Vector(at), watts)
    return outside(**EVENING)


def outside(azimuth, distance, up, aim, hfov):
    """A camera round the house: `up` metres above the deck, aimed `aim` metres to the right of the middle and up."""
    a = math.radians(azimuth)
    away = Vector((math.sin(a), -math.cos(a), 0))
    right = Vector((math.cos(a), math.sin(a), 0))
    c = bpy.data.cameras.new('Camera')
    o = S.add('Camera', c)
    o.location = away * distance + Vector((0, 0, up))
    o.rotation_euler = (right * aim[0] + away * 2.2 + Vector((0, 0, aim[1])) - o.location).to_track_quat('-Z', 'Y').to_euler()
    c.sensor_fit = 'HORIZONTAL'
    c.angle = math.radians(hfov)
    c.clip_start, c.clip_end = 0.05, 4000
    bpy.context.scene.camera = o
    return o


def joint(pieces):
    """Where six triangles meet, on the bare structure in the last sun."""
    S.light('day')
    S.ground()
    S.meadow(-21.3)
    S.grove()
    S.hills()
    S.deck()
    d = S.Dome(pieces)
    frames = d.frames()
    # From this close the wood shows its grain: darker lines, and the light a little lower to keep them.
    for n in frames.data.materials[0].node_tree.nodes:
        if n.type == 'VALTORGB' and len(n.color_ramp.elements) == 3:
            for el, c in zip(n.color_ramp.elements, ('#8f5f33', '#c99a63', '#e2bd87')):
                el.color = S.hexc(c)
        if n.type == 'BUMP':
            n.inputs['Strength'].default_value *= 1.8
    bpy.context.scene.view_settings.exposure -= 0.45
    node = Vector((-1.68, -2.49, 1.07))
    eye = Vector((-2.15, -3.72, 1.42))
    c = bpy.data.cameras.new('Camera')
    o = S.add('Camera', c)
    o.location = eye
    o.rotation_euler = (node + Vector((0.05, 0, 0.02)) - eye).to_track_quat('-Z', 'Y').to_euler()
    c.sensor_fit = 'HORIZONTAL'
    c.angle = math.radians(46)
    c.clip_start, c.clip_end = 0.02, 4000
    c.dof.use_dof = True
    c.dof.focus_distance = (node - eye).length
    c.dof.aperture_fstop = 1.6
    bpy.context.scene.camera = o
    return o
