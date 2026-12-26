"""Draws the app's icons (icons/*.png): an original horseshoe round a bright star, on the Treasures theme's crystal blue."""
import math, os, sys
from playwright.sync_api import sync_playwright

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
def star(x, y, r, n=8, k=0.36):
    pts = []
    for i in range(n * 2):
        a = i * math.pi / n - math.pi / 2
        R = r * k if i % 2 else (r if i % 4 == 0 else r * 0.6)
        pts.append("%.1f,%.1f" % (x + R * math.cos(a), y + R * math.sin(a)))
    return " ".join(pts)
def svg(scale, round_):
    holes = "".join('<circle cx="%.1f" cy="%.1f" r="8.5" fill="#7A4E12"/>' % (256 + 141 * math.cos(math.radians(a)), 252 + 150 * math.sin(math.radians(a))) for a in (-8, 24, 56, 124, 156, 188))
    crystal = lambda x, y, s, r: '<path transform="translate(%d %d) rotate(%d) scale(%s)" d="M0-60L28-20L14 50H-14L-28-20ZM-28-20H28M0-60L-9-20L-5 50M0-60L9-20L5 50" fill="#fff" fill-opacity=".2" stroke="#fff" stroke-opacity=".55" stroke-width="3.4" stroke-linejoin="round"/>' % (x, y, r, s)
    art = (crystal(74, 420, 1.2, -16) + crystal(136, 462, .8, 12) + crystal(446, 412, 1.25, 14) + crystal(386, 468, .75, -12) +
      '<path d="M150 104C76 170 74 300 132 372C164 412 206 432 256 432S348 412 380 372C438 300 436 170 362 104L318 132C366 186 368 280 332 330C312 358 286 372 256 372S200 358 180 330C144 280 146 186 194 132Z" fill="url(#gold)" stroke="#7A4E12" stroke-width="7" stroke-linejoin="round"/>'
      '<path d="M140 96L204 138M372 96L308 138" stroke="#7A4E12" stroke-width="20" stroke-linecap="round"/><path d="M140 96L204 138M372 96L308 138" stroke="#F6D77F" stroke-width="9" stroke-linecap="round"/>' + holes +
      '<polygon points="%s" fill="#fff" stroke="#7B4FC0" stroke-width="7" stroke-linejoin="round"/><polygon points="%s" fill="#fff"/><polygon points="%s" fill="#fff"/>' % (star(256, 236, 92), star(92, 92, 34), star(430, 74, 24)))
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512"><defs>'
      '<linearGradient id="bg" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#6FD0EE"/><stop offset=".55" stop-color="#2E8FC4"/><stop offset="1" stop-color="#7B4FC0"/></linearGradient>'
      '<linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF0B8"/><stop offset=".4" stop-color="#EDC35C"/><stop offset=".62" stop-color="#FFE9A3"/><stop offset="1" stop-color="#C58A2B"/></linearGradient></defs>'
      '<rect width="512" height="512" rx="%d" fill="url(#bg)"/><g transform="translate(256 256) scale(%s) translate(-256 -258)">%s</g></svg>' % (round_, scale, art))
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get("CHROME") or None)
    for name, size, scale, rnd in (("icon-192", 192, 1, 104), ("icon-512", 512, 1, 104), ("icon-maskable-512", 512, .78, 0), ("apple-touch-icon", 180, .94, 0)):
        p = b.new_page(viewport={"width": size, "height": size})
        p.set_content('<style>body{margin:0}svg{display:block;width:%dpx;height:%dpx}</style>%s' % (size, size, svg(scale, rnd)))
        p.screenshot(path=os.path.join(ROOT, "icons", name + ".png"), omit_background=True)
    b.close()
