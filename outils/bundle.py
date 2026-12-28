"""Lecteur UnityFS a acces direct (mmap) : n'extrait que ce qu'on demande."""
import mmap, struct, sys, os
import lz4.block
class Bundle:
    def __init__(s, path):
        s.f = open(path, 'rb'); s.m = mmap.mmap(s.f.fileno(), 0, access=mmap.ACCESS_READ); m = s.m; p = m.find(b'\0')+1
        s.ver = struct.unpack('>I', m[p:p+4])[0]; p += 4
        p = m.find(b'\0', p)+1; e = m.find(b'\0', p); s.unity = m[p:e].decode(); p = e+1
        size, c, u, fl = struct.unpack('>qIII', m[p:p+20]); p += 20
        if s.ver >= 7: p = (p+15)//16*16
        s.flags = fl; raw = m[p:p+c]; p += c
        if fl & 0x200: p = (p+15)//16*16
        d = raw if not fl & 63 else lz4.block.decompress(raw, uncompressed_size=u)
        q = 16; n = struct.unpack('>i', d[q:q+4])[0]; q += 4; s.blocks = []; off = p; uo = 0
        for _ in range(n):
            us, cs, bf = struct.unpack('>IIH', d[q:q+10]); q += 10; s.blocks.append((uo, us, off, cs, bf & 63)); off += cs; uo += us
        n = struct.unpack('>i', d[q:q+4])[0]; q += 4; s.nodes = {}
        for _ in range(n):
            o, z, _f = struct.unpack('>qqI', d[q:q+20]); q += 20; e = d.index(b'\0', q); s.nodes[d[q:e].decode()] = (o, z); q = e+1
        s.cache = {}
    def read(s, node, off, size):
        import bisect
        a = s.nodes[node][0]+off; end = a+size; out = []; i = bisect.bisect_right(s.blocks, a, key=lambda b: b[0])-1
        while a < end:
            uo, us, co, cs, t = s.blocks[i]; k = a-uo; n = min(us-k, end-a)
            if t == 0: out.append(s.m[co+k:co+k+n])
            else:
                x = s.cache.get(i)                                   # plusieurs lecteurs à la fois : on garde notre morceau, même si un autre vide la réserve
                if x is None:
                    x = lz4.block.decompress(s.m[co:co+cs], uncompressed_size=us)
                    if len(s.cache) > 256: s.cache.clear()
                    s.cache[i] = x
                out.append(x[k:k+n])
            a += n; i += 1
        return b''.join(out)
if __name__ == '__main__':
    import collections
    for p in sys.argv[1:]:
        b = Bundle(p); print(os.path.basename(p), b.unity, 'blocs', len(b.blocks), 'compression', dict(collections.Counter(x[4] for x in b.blocks)))
        for n, (o, z) in list(b.nodes.items())[:8]: print('   ', n, round(z/1e6, 1), 'Mo')
        if len(b.nodes) > 8: print('    ...', len(b.nodes), 'fichiers')
