"""구운 라이트맵의 얼룩을 OIDN으로 지운다 (bpy에 들어 있는 라이브러리를 직접 부른다)"""
import ctypes as C, glob, os, numpy as np
_d = None
def lib():
    global _d
    if _d: return _d
    import importlib.util as U; p = os.path.join(os.path.dirname(U.find_spec('bpy').origin), 'lib'); [C.CDLL(f, C.RTLD_GLOBAL) for f in sorted(glob.glob(p + '/libtbb.so*'))[:1]]; L = C.CDLL(p + '/libOpenImageDenoise.so.2'); P, Z = C.c_void_p, C.c_size_t
    for n, r, a in (('oidnNewDevice', P, [C.c_int]), ('oidnCommitDevice', None, [P]), ('oidnNewFilter', P, [P, C.c_char_p]), ('oidnSetSharedFilterImage', None, [P, C.c_char_p, P, C.c_int, Z, Z, Z, Z, Z]), ('oidnSetFilterBool', None, [P, C.c_char_p, C.c_bool]), ('oidnCommitFilter', None, [P]), ('oidnExecuteFilter', None, [P]), ('oidnGetDeviceError', C.c_int, [P, C.POINTER(C.c_char_p)]), ('oidnReleaseFilter', None, [P])): f = getattr(L, n); f.restype, f.argtypes = r, a
    D = L.oidnNewDevice(1); L.oidnCommitDevice(D); _d = L, D; return _d
def denoise(px):
    L, D = lib(); a = np.ascontiguousarray(px, 'f4').copy(); o = np.zeros_like(a); h, w = a.shape[:2]; e = C.c_char_p()
    for kind in (b'RTLightmap', b'RT'):
        F = L.oidnNewFilter(D, kind)
        for n, m in ((b'color', a), (b'output', o)): L.oidnSetSharedFilterImage(F, n, m.ctypes.data, 3, w, h, 0, 0, 0)
        if kind == b'RT': L.oidnSetFilterBool(F, b'hdr', True)
        L.oidnCommitFilter(F); L.oidnExecuteFilter(F); L.oidnReleaseFilter(F)
        if not L.oidnGetDeviceError(D, C.byref(e)): return o
    raise RuntimeError(e.value)
