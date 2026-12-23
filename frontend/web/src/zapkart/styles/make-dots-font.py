"""Makes password-dots.ttf: one round dot for hidden passwords, the same size on every device.
Phones draw hidden text with a much larger circle (U+25CF) than computers (U+2022), so the font has both.
Run: python3 make-dots-font.py. Change SIZE (thousandths of the text size) to make the dot bigger or smaller."""
import math, pathlib, struct

SIZE, WIDTH, MIDDLE = 330, 520, 350
DOTS = [0x2022, 0x25CF]
p = struct.pack
pad = lambda b: b + b'\0' * (-len(b) % 4)
total = lambda b: sum(struct.unpack(f'>{len(pad(b)) // 4}I', pad(b))) & 0xFFFFFFFF

# The dot: 8 points on the circle and 8 curve handles between them, clockwise
r, handle = SIZE / 2, SIZE / 2 / math.cos(math.pi / 8)
points = [(round(WIDTH / 2 + d * math.cos(a)), round(MIDDLE + d * math.sin(a))) for i in range(16) for d, a in [(handle if i % 2 else r, -i * math.pi / 8)]]
xs, ys = zip(*points)
box = (min(xs), min(ys), max(xs), max(ys))
steps = lambda v: b''.join(p('>h', b - a) for a, b in zip((0, *v), v))
dot = pad(p('>5h', 1, *box) + p('>HH', 15, 0) + bytes(1 - i % 2 for i in range(16)) + steps(xs) + steps(ys))

# Glyph 0 (missing character) is empty, glyph 1 is the dot
ends = [*DOTS, 0xFFFF]
n = len(ends)
sub = p('>4H', n * 2, 4, 1, n * 2 - 4) + p(f'>{n}H', *ends) + p('>H', 0) + p(f'>{n}H', *ends) + p(f'>{n}H', *[(1 - c) & 0xFFFF for c in ends]) + p(f'>{n}H', *[0] * n)
cmap = p('>HHHHI', 0, 1, 3, 1, 12) + p('>HHH', 4, len(sub) + 6, 0) + sub
names = [(1, 'ZapKart Dots'), (2, 'Regular'), (3, 'ZapKart Dots 1'), (4, 'ZapKart Dots'), (5, 'Version 1.0'), (6, 'ZapKartDots')]
text, rows = b'', b''
for key, value in names:
    raw = value.encode('utf-16-be')
    rows += p('>6H', 3, 1, 0x409, key, len(raw), len(text))
    text += raw
tables = {
    b'OS/2': p('>HhHHH', 4, WIDTH, 400, 5, 0) + p('>10h', 650, 600, 0, 75, 650, 600, 0, 350, 50, 250) + p('>h', 0) + bytes(10) + p('>4I', 0, 0, 0, 0) + b'ZAPK'
            + p('>HHH', 0x40, DOTS[0], DOTS[-1]) + p('>hhh', 950, -250, 0) + p('>HH', 950, 250) + p('>II', 1, 0) + p('>hhHHH', 500, 700, 0, 32, 1),
    b'cmap': cmap,
    b'glyf': dot,
    b'head': p('>IIIIHHqq4hHHhhh', 0x10000, 0x10000, 0, 0x5F0F3CF5, 3, 1000, 0, 0, *box, 0, 8, 2, 1, 0),
    b'hhea': p('>I3hH3hhhh4hhH', 0x10000, 950, -250, 0, WIDTH, 0, WIDTH - box[2], box[2], 1, 0, 0, 0, 0, 0, 0, 0, 2),
    b'hmtx': p('>HhHh', WIDTH, 0, WIDTH, box[0]),
    b'loca': p('>3I', 0, 0, len(dot)),
    b'maxp': p('>IH13H', 0x10000, 2, 16, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0),
    b'name': p('>HHH', 0, len(names), 6 + len(rows)) + rows + text,
    b'post': p('>IIhhIIIII', 0x30000, 0, -100, 50, 0, 0, 0, 0, 0),
}
count = len(tables)
power = int(math.log2(count))
head = p('>IHHHH', 0x10000, count, 16 << power, power, count * 16 - (16 << power))
at, listing, body = 12 + 16 * count, b'', b''
for tag, data in tables.items():
    if tag == b'head':
        head_at = at + len(body)
    listing += p('>4sIII', tag, total(data), at + len(body), len(data))
    body += pad(data)
font = bytearray(head + listing + body)
font[head_at + 8:head_at + 12] = p('>I', (0xB1B0AFBA - total(bytes(font))) & 0xFFFFFFFF)
pathlib.Path(__file__).with_name('password-dots.ttf').write_bytes(font)
