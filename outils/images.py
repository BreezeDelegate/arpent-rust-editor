"""Compresse les images des modèles (BC7, avec toutes leurs réductions). Tourne dans plusieurs programmes à la fois : la compression n'avance qu'une image à la fois dans un seul."""
import multiprocessing, os, threading
import numpy as np, etcpak
from PIL import Image
C, T = '', 1024
def regle(c, t):
    global C, T; C, T = c, t
def aide(c, t):
    """Départ d'un programme d'aide : il s'arrête avec celui qui l'a lancé, même si celui-ci est tué d'un coup."""
    regle(c, t); m = multiprocessing.parent_process()
    if m: threading.Thread(target=lambda: (m.join(), os._exit(1)), daemon=True).start()
R = etcpak.BC7CompressBlockParams(); R.m_max_partitions = 8     # un quart de temps en moins pour 0,1 dB (48,5 contre 48,6) : invisible
def bc7(i, t): return etcpak.compress_bc7(i.tobytes(), max(t, 4), max(t, 4), R)
def ouvre(fn):
    im = Image.open(fn).convert('RGBA'); return im if im.size == (T, T) else im.resize((T, T), Image.BILINEAR)
def compresse(im):
    out = []; t = T
    while True:
        i = im if im.width == t else im.resize((t, t), Image.BOX)
        if t < 4: i = i.resize((4, 4))
        out.append(bc7(i, t)); 
        if t == 1: return b''.join(out)
        t //= 2; im = i if i.width == t*2 else im
def feuillage(im):
    """Réductions d'une image découpée : la couleur ne se mélange pas au fond vide, et les feuilles gardent leur surface."""
    a = np.asarray(im).astype('f4')/255; plein = (a[..., 3] > .5).mean(); out = []; t = T; p = np.dstack([a[..., :3]*a[..., 3:], a[..., 3]])
    while True:
        al = p[..., 3]; fond = p[..., :3].sum((0, 1))/max(al.sum(), 1e-6); c = np.where(al[..., None] > .004, p[..., :3]/np.maximum(al[..., None], .004), fond); s = np.quantile(al, 1-plein) if t < T and 0 < plein < 1 else .5; q = np.clip(al*(.5/max(s, .05)), 0, 1)
        i = Image.fromarray((np.clip(np.dstack([c, q]), 0, 1)*255+.5).astype('u1')); i = i.resize((4, 4)) if t < 4 else i
        out.append(bc7(i, t))
        if t == 1: return b''.join(out)
        t //= 2; p = p.reshape(t, 2, t, 2, 4).mean((1, 3))
def fcoul(k):
    if k.startswith('feuille:'): return feuillage(ouvre(f'{C}/tex/{k[8:]}'))
    if k.startswith('melange:'):
        a, b, inv = k[8:].split('|'); r = ouvre(f'{C}/tex/{a}').copy(); q = np.asarray(ouvre(f'{C}/tex/{b}'))[..., 0]; r.putalpha(Image.fromarray(255-q if inv == '1' else q)); return compresse(r)
    if k.startswith('sol/'): return compresse(ouvre(f'{C}/{k}'))
    return compresse(Image.new('RGBA', (T, T), (255,)*4) if k == 'blanc' else ouvre(k if '/' in k else f'{C}/tex/{k}'))
def frel(k):
    n, g, s = k
    if s == 'SOL': return compresse(ouvre(f'{C}/{n}'))
    a = np.zeros((T, T, 4), 'u1'); a[..., :2] = 128; a[..., 2] = 255; a[..., 3] = 0
    if n and n != 'plat':
        x = np.asarray(ouvre(f'{C}/tex/{n}')); a[..., 0] = x[..., 3] if (x[::37, ::37, 0] > 245).mean() > .6 else x[..., 0]; a[..., 1] = x[..., 1]
    if g: x = np.asarray(ouvre(f'{C}/tex/{g}')); a[..., 2] = x[..., 3]; a[..., 3] = x[..., 0] if s == 'M' else np.where(x[..., :3].max(-1) > 110, x[..., :3].max(-1), 0)
    return compresse(Image.fromarray(a))
