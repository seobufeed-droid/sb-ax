# .ico + manifest -> rsrc_windows_amd64.syso (COFF .rsrc), linked automatically by `go build`
import struct, sys
ico = open(sys.argv[1], 'rb').read()
manifest = open(sys.argv[2], 'rb').read()
out = sys.argv[3]
_, _, n = struct.unpack_from('<HHH', ico, 0)
imgs = []
for i in range(n):
    w, h, cc, r, planes, bc, size, off = struct.unpack_from('<BBBBHHII', ico, 6 + 16 * i)
    imgs.append((w, h, cc, planes, bc, ico[off:off + size]))
grp = struct.pack('<HHH', 0, 1, n) + b''.join(
    struct.pack('<BBBBHHIH', w, h, cc, 0, planes or 1, bc or 32, len(d), i + 1) for i, (w, h, cc, planes, bc, d) in enumerate(imgs))
LANG = 0x0409
# tree: type -> [(id, data)]
tree = [(3, [(i + 1, d[5]) for i, d in enumerate(imgs)]), (14, [(1, grp)]), (24, [(1, manifest)])]

def dirhdr(cnt):
    return struct.pack('<IIHHHH', 0, 0, 0, 0, 0, cnt)

# compute sizes: root dir, type dirs, name dirs (lang level)
root_sz = 16 + 8 * len(tree)
type_szs = [16 + 8 * len(items) for _, items in tree]
lang_cnt = sum(len(items) for _, items in tree)
lang_sz_each = 16 + 8
off = root_sz
type_offs = []
for s in type_szs:
    type_offs.append(off); off += s
lang_offs = []
for _, items in tree:
    lo = []
    for _ in items:
        lo.append(off); off += lang_sz_each
    lang_offs.append(lo)
data_entry_offs = []
for _, items in tree:
    de = []
    for _ in items:
        de.append(off); off += 16
    data_entry_offs.append(de)
blob_offs = []
for _, items in tree:
    bo = []
    for _, d in items:
        off = (off + 7) & ~7
        bo.append(off); off += len(d)
    blob_offs.append(bo)
total = (off + 7) & ~7
sec = bytearray(total)
struct.pack_into('<IIHHHH', sec, 0, 0, 0, 0, 0, 0, len(tree))
relocs = []
for ti, (tid, items) in enumerate(tree):
    struct.pack_into('<II', sec, 16 + 8 * ti, tid, 0x80000000 | type_offs[ti])
    struct.pack_into('<IIHHHH', sec, type_offs[ti], 0, 0, 0, 0, 0, len(items))
    for ii, (rid, d) in enumerate(items):
        struct.pack_into('<II', sec, type_offs[ti] + 16 + 8 * ii, rid, 0x80000000 | lang_offs[ti][ii])
        lo = lang_offs[ti][ii]
        struct.pack_into('<IIHHHH', sec, lo, 0, 0, 0, 0, 0, 1)
        struct.pack_into('<II', sec, lo + 16, LANG, data_entry_offs[ti][ii])
        de = data_entry_offs[ti][ii]
        struct.pack_into('<IIII', sec, de, blob_offs[ti][ii], len(d), 0, 0)
        relocs.append(de)
        sec[blob_offs[ti][ii]:blob_offs[ti][ii] + len(d)] = d
raw_ptr = 20 + 40
rel_ptr = raw_ptr + len(sec)
sym_ptr = rel_ptr + 10 * len(relocs)
hdr = struct.pack('<HHIIIHH', 0x8664, 1, 0, sym_ptr, 1, 0, 0)
sh = struct.pack('<8sIIIIIIHHI', b'.rsrc', 0, 0, len(sec), raw_ptr, rel_ptr, 0, len(relocs), 0, 0x40000040)
rel = b''.join(struct.pack('<IIH', r, 0, 3) for r in relocs)
sym = struct.pack('<8sIhHBB', b'.rsrc', 0, 1, 0, 3, 0)
open(out, 'wb').write(hdr + sh + bytes(sec) + rel + sym + struct.pack('<I', 4))
print('ok', len(sec), len(relocs))
