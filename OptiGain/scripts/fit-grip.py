"""Run via node scripts/fit-grip.mjs with NumPy and SciPy. Units are mm."""
import numpy as np, json, scipy.optimize as so, sys, os
root = sys.argv[1] + os.sep

def solve(key):
    p, f = json.load(open(root + key + '.json'))
    keys = list(p)
    raw = np.array([j[0] for j in p.values()]) * 1000
    raw[:, 0] *= 1 if key[1] == 'L' else -1
    _, ix, inv = np.unique(raw.round(3), axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel()
    xz = raw[ix][:, [0, 2]]
    idx = {int(k): int(v) for k, v in zip(keys, inv)}
    faces = np.array([[idx[i] for i in face] for face in f])
    edges = np.unique(np.sort(np.stack((faces, np.roll(faces, 1, axis=1)), axis=2).reshape(-1, 2), axis=1), axis=0)
    i, j = edges.T
    n = len(ix)
    a = np.arctan2(xz[:, 1], xz[:, 0])
    r = np.linalg.norm(xz, axis=1)
    for k, index in enumerate(ix):
        name = p[keys[index]][1]
        if name.startswith('Thumb') and a[k] < 0:
            a[k] += 2 * np.pi
        if name.startswith(('Index', 'Ring', 'Little', 'Middle')) and a[k] > np.pi / 2:
            a[k] -= 2 * np.pi
        if name.startswith(('Hand', 'Forearm')) and a[k] < -0.9:
            a[k] += 2 * np.pi
    # Unwrap neighbouring angles across the branch cut.
    for _ in range(5):
        means = (np.bincount(i, a[j], minlength=n) + np.bincount(j, a[i], minlength=n)) / np.maximum(1, np.bincount(np.r_[i, j], minlength=n))
        a += np.round((means - a) / (2 * np.pi)) * 2 * np.pi
    rest = np.array([p[keys[k]][3] for k in ix]) * 1000
    natural = np.linalg.norm(rest[i] - rest[j], axis=1)
    initial = np.linalg.norm(raw[ix[i]] - raw[ix[j]], axis=1)
    z = raw[ix[i], 1] - raw[ix[j], 1]
    source = json.load(open(root + 'rest-' + key + '.json'))[0]
    bare = np.array([source.get(keys[k], p[keys[k]])[0] for k in ix]) * 1000
    bare[:, 0] *= 1 if key[1] == 'L' else -1
    rawxz = bare[:, [0, 2]]
    weight = np.where(np.linalg.norm(xz - rawxz, axis=1) > 3, 0.05, 1.0)
    local = (np.minimum(r[i], r[j]) < 35) & (np.maximum(np.abs(raw[ix[i], 1]), np.abs(raw[ix[j], 1])) < 62)
    target = np.where(local, np.clip(initial, 0.8 * natural, 1.12 * natural), initial)
    print('max edge', initial.max(), natural.max())
    x = np.r_[a * 20, r]

    # Each endpoint admits an interval of supporting tangent planes.
    # Penalize gaps between those intervals and strain of local edges.
    def cost(x):
        t = x[:n] / 20
        l = x[n:]
        d = t[i] - t[j]
        arc = np.arccos(14.15 / l)
        bad = np.maximum(0, np.abs(d) - arc[i] - arc[j])

        def collect(k, q):
            return np.bincount(k, q, minlength=n)
        pen = w * bad
        tg = pen * np.sign(d)
        gr = weight * (l - r) - (collect(i, pen) + collect(j, pen)) * 14.15 / (l * np.sqrt(l * l - 14.15 ** 2))
        gt = weight * (t - a) * 400 + collect(i, tg) - collect(j, tg)
        co = np.cos(t)
        si = np.sin(t)
        dx = (co * l)[i] - (co * l)[j]
        dy = (si * l)[i] - (si * l)[j]
        L = np.sqrt(dx * dx + dy * dy + z * z + 1e-09)
        k = 4
        D = k * (L - target) / L
        gx = collect(i, dx * D) - collect(j, dx * D)
        gy = collect(i, dy * D) - collect(j, dy * D)
        gt += l * (gy * co - gx * si)
        gr += gx * co + gy * si
        return (0.5 * k * np.sum((L - target) ** 2) + 0.5 * (np.sum(weight * (t - a) ** 2) * 400 + np.sum(weight * (l - r) ** 2) + pen @ bad), np.r_[gt / 20, gr])
    for w in [1000, 50000, 500000, 2000000]:
        res = so.minimize(cost, x, jac=True, bounds=[(None, None)] * n + [(14.26, None)] * n, method='L-BFGS-B', options={'maxiter': 200, 'maxcor': 5})
        x = res.x
    t = x[:n] / 20
    l = x[n:]
    dest = np.c_[np.cos(t) * l, np.sin(t) * l]
    diff = dest - xz
    diff[:, 0] *= 1 if key[1] == 'L' else -1
    print('bare max', np.linalg.norm(dest - rawxz, axis=1).max(), 'edge after', np.sqrt(((dest[i] - dest[j]) ** 2).sum(axis=1) + z * z).max())
    if np.max(np.abs(t[i] - t[j]) - np.arccos(14.15 / l[i]) - np.arccos(14.15 / l[j])) > 0.001:
        raise ValueError('Angular clearance did not converge')
    out = []
    for k, v in zip(keys, inv):
        if np.linalg.norm(diff[v]) < 0.03:
            continue
        mat = np.array(p[k][2]).reshape((3, 3)).T
        z = np.linalg.solve(mat, [diff[v, 0], 0, diff[v, 1]])
        out.extend([int(k), *np.round(z * 1000).astype(int).tolist()])
    print(key, len(out) // 4, 'maxWorld', np.linalg.norm(diff, axis=1).max(), 'maxBind', np.linalg.norm(np.array(out).reshape(-1, 4)[:, 1:], axis=1).max() / 1000, 'maxA', np.abs(t - a).max())
    return out
out = {'Tripo_Man': {}, 'Tripo_Woman': {}}
for k in ['mL', 'mR', 'fL', 'fR']:
    out['Tripo_Man' if k[0] == 'm' else 'Tripo_Woman'][k[1]] = solve(k)
open('ui/studio/gripOffsets.js', 'w').write('export const gripOffsets=' + json.dumps(out, separators=(',', ':')) + ';\n')
