"""Ouvre un fichier du jeu sans fabriquer la fiche de chacun de ses objets : 1,3 million d'objets, on n'en lit que quelques dizaines.
La table est lue d'un bloc, chaque fiche est faite au premier besoin. Même résultat que UnityPy, sans les 9 secondes d'attente."""
import struct, numpy as np
from UnityPy.files import SerializedFile as SF, ObjectReader
from UnityPy.files.SerializedFile import SerializedFileHeader, SerializedType, FileIdentifier, LocalSerializedObjectIdentifier, ContainerHelper, BuildTarget
from UnityPy.helpers.TypeTreeNode import TypeTreeNode, _get_blob_node_struct
from UnityPy.streams import EndianBinaryReader
from UnityPy.enums import ClassIDType

class Forme(SerializedType):
    """La description des champs d'un genre d'objet, déchiffrée seulement si on lit un objet de ce genre."""
    __slots__ = ('_brut', '_node')
    @property
    def node(s):
        if s._node is None and s._brut: s._node = TypeTreeNode.parse_blob(EndianBinaryReader(s._brut[0], s._brut[1]), s._brut[2])
        return s._node
    @node.setter
    def node(s, v): s._node = v; s._brut = None
def forme(r, sf, ref):
    v = sf.header.version; t = Forme.__new__(Forme); c = r.read_int(); t._node = None; t._brut = None; t.__attrs_init__(c); t.is_stripped_type = r.read_boolean(); t.script_type_index = r.read_short()
    if (ref and t.script_type_index >= 0) or c == 114: t.script_id = r.read_bytes(16)
    t.old_type_hash = r.read_bytes(16)
    if sf._enable_type_tree:
        if v >= 23: t.type_tree_content_hash = r.read_bytes(16); t.type_tree_serialized_size = r.read_int()
        if v < 23 or t.type_tree_serialized_size:
            a = r.Position; r.Position += 8 if v >= 23 else 0; n, s = r.read_int(), r.read_int(); z = r.Position-a+_get_blob_node_struct(r.endian, v)[0].size*n+s; r.Position = a; t._brut = (r.read(z), r.endian, v)
        if ref: t.m_ClassName, t.m_NameSpace, t.m_AssemblyName = r.read_string_to_null(), r.read_string_to_null(), r.read_string_to_null()
        else: t.type_dependencies = r.read_int_array()
    return t

class Objets:
    """Se lit comme un dictionnaire {numéro: objet}."""
    def __init__(s, sf, r, n):
        s.sf, s.r, s.faits = sf, r, {}; d = np.dtype([('id', '<i8'), ('a', '<i8'), ('z', '<u4'), ('t', '<i4')]); s.T = np.frombuffer(bytes(r.read(24*n)), d); s.id = s.T['id']; s.ordre = None if n < 2 or (s.id[1:] > s.id[:-1]).all() else np.argsort(s.id, kind='stable'); s.tri = s.id if s.ordre is None else s.id[s.ordre]
    def rang(s, k):
        i = int(np.searchsorted(s.tri, k)); return None if i >= len(s.tri) or s.tri[i] != k else i if s.ordre is None else int(s.ordre[i])
    def fait(s, i):
        x = s.T[i]; k = int(x['id']); o = s.faits.get(k)
        if o is None: t = s.sf.types[x['t']]; o = s.faits[k] = ObjectReader(s.sf, s.r, k, int(x['t']), t, t.class_id, ClassIDType(t.class_id), int(x['a'])+s.sf.header.data_offset, int(x['z']), None, None)
        return o
    def get(s, k, d=None): i = s.rang(k); return d if i is None else s.fait(i)
    def __getitem__(s, k):
        i = s.rang(k)
        if i is None: raise KeyError(k)
        return s.fait(i)
    def __contains__(s, k): return s.rang(k) is not None
    def __len__(s): return len(s.T)
    def __iter__(s): return (int(k) for k in s.id)
    keys = __iter__
    def values(s): return (s.fait(i) for i in range(len(s.T)))
    def items(s): return ((int(s.id[i]), s.fait(i)) for i in range(len(s.T)))

class Fichier(SF):
    def __init__(s, r, parent=None, name=None):
        a = r.Position; h = SerializedFileHeader(r); e = r.read_boolean()
        if h.version < 22 or e: r.Position = a; return SF.__init__(s, r, parent, name)       # format inattendu : la lecture d'origine
        super(SF, s).__init__(parent=parent, name=name); s.reader = r; s.header = h; h.endian = '<'; h.reserved = r.read_bytes(3); h.metadata_size = r.read_u_int(); h.file_size = r.read_long(); h.data_offset = r.read_long(); s.unknown = r.read_long(); r.endian = '<'
        s._cache = {}; s.set_version(r.read_string_to_null()); s._m_target_platform = r.read_int(); s.target_platform = BuildTarget(s._m_target_platform); s._enable_type_tree = r.read_boolean(); s.big_id_enabled = 0
        s.types = [forme(r, s, False) for _ in range(r.read_int())]; n = r.read_int(); r.align_stream(); s.objects = Objets(s, r, n)
        s.script_types = [LocalSerializedObjectIdentifier(h, r) for _ in range(r.read_int())]; s.externals = [FileIdentifier(h, r) for _ in range(r.read_int())]; s.ref_types = [forme(r, s, True) for _ in range(r.read_int())]; s.userInformation = r.read_string_to_null(); s.assetbundle = None; s._container = ContainerHelper([])
