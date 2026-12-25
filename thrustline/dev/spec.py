# python3 dev/spec.py out.png file.wav ...   draws one spectrogram per file (log frequency, 40 Hz to 16 kHz)
import sys, wave, numpy as np, struct, zlib
def png(path, a):
    h, w, _ = a.shape; raw = b''.join(b'\0' + a[y].tobytes() for y in range(h)); c = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d)); open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + c(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + c(b'IDAT', zlib.compress(raw, 6)) + c(b'IEND', b''))
W, H = 760, 210; out = []
for f in sys.argv[2:]:
    w = wave.open(f); x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(float).reshape(-1, 2).mean(1) / 32767; n = 4096; win = np.hanning(n); pos = np.linspace(0, max(1, len(x) - n), W).astype(int); S = np.array([np.abs(np.fft.rfft(np.pad(x[p:p + n], (0, max(0, n - len(x[p:p + n])))) * win)) for p in pos]).T; fr = np.geomspace(40, 16000, H); k = np.clip(fr / 44100 * n, 0, n // 2 - 1); D = 20 * np.log10(S[np.floor(k).astype(int)] * (1 - k % 1)[:, None] + S[np.floor(k).astype(int) + 1] * (k % 1)[:, None] + 1e-6); D = np.clip((D + 35) / 85, 0, 1)[::-1]; img = np.stack([np.clip(D * 2.2 - 0.6, 0, 1), np.clip(D * 1.8 - 0.8, 0, 1) ** 1.1, np.clip(np.sin(D * 3.1) * 0.8, 0, 1)], -1)
    for hz in (100, 1000, 10000): y = H - 1 - int(np.log(hz / 40) / np.log(400) * (H - 1)); img[y, ::6] = 0.7
    out.append((img * 255).astype(np.uint8)); out.append(np.full((6, W, 3), 255, np.uint8))
png(sys.argv[1], np.vstack(out))
