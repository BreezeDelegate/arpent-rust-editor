"""Index des fichiers de Rust : ouvre un fichier serialise sans copie memoire, resout les references entre bundles."""
import glob, os, UnityPy
from UnityPy.files import SerializedFile
from UnityPy.streams import EndianBinaryReader
from bundle import Bundle
from rapide import Fichier
ROOT = (os.environ.get('RUST_DOSSIER') or 'C:/Program Files (x86)/Steam/steamapps/common/Rust')+'/Bundles'    # l'éditeur dit où est le jeu
class Game:
    def __init__(s):
        s.where, s.open_ = {}, {}
        for p in glob.glob(ROOT+'/*/*.bundle'):
            b = Bundle(p)
            for n in b.nodes: s.where[n.lower()] = (b, n)
        s.env = UnityPy.Environment()
    def view(s, name):
        b, n = s.where[name.lower()]; o, z = b.nodes[n]; assert all(x[4] == 0 for x in b.blocks), n
        a = b.blocks[0][2]+o; return memoryview(b.m)[a:a+z]
    def sf(s, name):
        k = os.path.basename(name).lower()
        if k not in s.open_: s.open_[k] = Fichier(EndianBinaryReader(s.view(k)), s.env, k) if k in s.where else None
        return s.open_[k]
    def deref(s, f, p):
        """PPtr (file_id, path_id) vu depuis f -> ObjectReader ou None"""
        fid, pid = (p.m_FileID, p.m_PathID) if hasattr(p, 'm_PathID') else p
        if not pid: return None
        g = f if fid == 0 else s.sf(f.externals[fid-1].path) or s.base(f.externals[fid-1].path)
        return g.objects.get(pid) if g else None
    def base(s, path):
        """Formes de base de Unity (cube, sphere...) : elles vivent hors des bundles, dans le jeu installe."""
        n = os.path.basename(path).lower()
        if n not in ('unity default resources', 'unity_builtin_extra', 'resources.assets', 'sharedassets0.assets', 'globalgamemanagers.assets'): return None
        if n not in s.open_ or s.open_[n] is None:
            q = next((x for x in (f'{ROOT}/../RustClient_Data/Resources/{n}', f'{ROOT}/../RustClient_Data/{n}') if os.path.exists(x)), None)
            s.open_[n] = next(iter(UnityPy.load(q).files.values())) if q else None
        return s.open_[n]
