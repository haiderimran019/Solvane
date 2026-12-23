"""Draws the Solvane icon (rounded square with an arrow) as PNGs. No dependencies."""
import math
import os
import struct
import zlib

ACCENT = (47, 111, 94)
ARROW = (255, 255, 255)
OUT = os.path.join(os.path.dirname(__file__), '..', 'extension', 'icons')


def seg_dist(px, py, ax, ay, bx, by):
    dx, dy = bx - ax, by - ay
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def in_round_rect(x, y, size, radius):
    cx = min(max(x, radius), size - radius)
    cy = min(max(y, radius), size - radius)
    return math.hypot(x - cx, y - cy) <= radius


def pixel(x, y, size):
    # Coordinates in a 24-unit space, like the inline SVG used in the UI.
    u = 24.0 / size
    sx, sy = x * u, y * u
    if not in_round_rect(sx, sy, 24.0, 6.0):
        return None
    half = 1.35
    strokes = [(6, 12, 17, 12), (12.5, 7, 17.5, 12), (12.5, 17, 17.5, 12)]
    if any(seg_dist(sx, sy, *s) <= half for s in strokes):
        return ARROW
    return ACCENT


def render(size, samples=4):
    rows = []
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            acc = [0, 0, 0]
            hits = 0
            for j in range(samples):
                for i in range(samples):
                    c = pixel(x + (i + 0.5) / samples, y + (j + 0.5) / samples, size)
                    if c:
                        hits += 1
                        for k in range(3):
                            acc[k] += c[k]
            if hits:
                row += bytes([acc[0] // hits, acc[1] // hits, acc[2] // hits, round(255 * hits / samples ** 2)])
            else:
                row += bytes([0, 0, 0, 0])
        rows.append(bytes(row))
    raw = b''.join(rows)

    def chunk(tag, data):
        body = tag + data
        return struct.pack('>I', len(data)) + body + struct.pack('>I', zlib.crc32(body) & 0xFFFFFFFF)

    header = struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', header) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b'')


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for size in (16, 32, 48, 128):
        with open(os.path.join(OUT, f'icon{size}.png'), 'wb') as f:
            f.write(render(size))
    print('icons written to', os.path.normpath(OUT))
