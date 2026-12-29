"""Draws the diagrams in this folder. Edit the text here, not in the SVG files.

    pip install fonttools brotli
    python docs/diagrams/build.py

Style: solid blocks that stand out of the page. Every shape is a flat front face with a darker right side and a
darker underside. No transparency, blur, gradients or thin outlines. Lettering is converted to outlines, so it
looks the same on every system.
"""
import io
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

HERE = Path(__file__).parent
FONT = HERE.parents[1] / "skills/athenyx/assets/lexend.woff2"

PAPER, INK, SOFT = "#e7eaee", "#24160a", "#574c42"
# name: (front, right side, underside, text on the front, side of raised letters)
SKIN = {
    "umber": ("#4a2805", "#2c1701", "#1a0d00", "#ffffff", "#1a0d00"),
    "gold": ("#f2d60d", "#b89f00", "#8a7600", "#2b1800", "#b89f00"),
    "white": ("#ffffff", "#b4bdc8", "#8d98a5", "#24160a", "#b4bdc8"),
    "red": ("#c81e2a", "#8f1019", "#680a11", "#ffffff", "#680a11"),
    "orange": ("#f08a24", "#b85f0c", "#894505", "#2b1800", "#b85f0c"),
    "green": ("#157a45", "#0c5730", "#073f22", "#ffffff", "#073f22"),
    "blue": ("#2a66a3", "#1a4876", "#113456", "#ffffff", "#113456"),
    "grey": ("#5f6a76", "#444d57", "#30373f", "#ffffff", "#30373f"),
}

_fonts = {}


def font(weight):
    if weight not in _fonts:
        f = instantiateVariableFont(TTFont(FONT), {"wght": weight})
        _fonts[weight] = (f.getGlyphSet(), f.getBestCmap(), f["head"].unitsPerEm)
    return _fonts[weight]


def measure(text, size, weight=400):
    glyphs, cmap, upm = font(weight)
    return sum(glyphs[cmap[ord(c)]].width for c in text) * size / upm


def wrap(text, size, width, weight=400):
    lines, line = [], ""
    for word in text.split():
        trial = f"{line} {word}".strip()
        if line and measure(trial, size, weight) > width:
            lines.append(line)
            line = word
        else:
            line = trial
    return lines + [line]


class Picture:
    def __init__(self, name, height, title, subtitle=None):
        self.name, self.h, self.out, self.shapes = name, height, [], {}
        self.words = [title]
        self.text(30, 58, title, 34, 700)
        if subtitle:
            self.text(30, 94, subtitle, 20, 400, SOFT)

    def text(self, x, y, text, size=20, weight=400, fill=INK, anchor="start", raised=0, side=None):
        """One line. `raised` gives the letters a solid side of that many pixels."""
        glyphs, cmap, upm = font(weight)
        width, scale = measure(text, size, weight), size / upm
        x -= {"start": 0, "middle": width / 2, "end": width}[anchor]
        assert x >= 0 and x + width <= 1200, f"{self.name}: does not fit: {text}"
        letters, at = [], 0
        for c in text:  # each letter shape is stored once and reused
            name = cmap[ord(c)]
            key = f"{name}{weight}"
            if key not in self.shapes:
                pen = SVGPathPen(glyphs, ntos=lambda v: f"{v:.0f}")
                glyphs[name].draw(TransformPen(pen, (1, 0, 0, -1, 0, 0)))
                self.shapes[key] = pen.getCommands()
            if self.shapes[key]:
                letters.append(f'<use href="#{key}" x="{at:.0f}"/>')
            at += glyphs[name].width
        for i in range(raised, -1, -1):
            self.out.append(f'<g fill="{side if i else fill}" transform="translate({x + i:.1f} {y + i:.1f})scale({scale:.4f})">{"".join(letters)}</g>')
        self.words.append(text)

    def solid(self, points, skin, depth):
        """Any polygon (clockwise) pushed out of the page: visible sides first, then the front."""
        front, right, under = SKIN[skin][:3]
        n = len(points)
        for i in range(n):
            (ax, ay), (bx, by) = points[i], points[(i + 1) % n]
            nx, ny = by - ay, ax - bx  # outward normal of a clockwise polygon (y points down)
            if nx + ny <= 0:
                continue
            quad = [(ax, ay), (bx, by), (bx + depth, by + depth), (ax + depth, ay + depth)]
            fill = right if nx > ny else under
            self.out.append(f'<polygon fill="{fill}" stroke="{fill}" stroke-width=".6" points="{fmt(quad)}"/>')
        self.out.append(f'<polygon fill="{front}" points="{fmt(points)}"/>')

    def block(self, x, y, w, h, skin, head=None, body=(), depth=14, align="start", size=19, head_size=26, raised=0, pad=20, mid=False):
        """A block with a heading and paragraphs. A paragraph starting with "- " is a bullet."""
        self.solid([(x, y), (x + w, y), (x + w, y + h), (x, y + h)], skin, depth)
        colour, side = SKIN[skin][3:]
        rows = []  # (text, size, weight, gap above, indent, bullet)
        if head:
            rows.append((head, head_size, 700, 0, 0, False))
        for para in [body] if isinstance(body, str) else body:
            weight, bullet = 400, para.startswith("- ")
            if para.startswith("*"):
                para, weight = para[1:], 600
            indent = 20 if bullet else 0
            for i, line in enumerate(wrap(para[2:] if bullet else para, size, w - 2 * pad - indent, weight)):
                rows.append((line, size, weight, ((5 if size < 18 else 12) if i == 0 else 0), indent, bullet and i == 0))
        total = sum(r[1] * 1.36 + r[3] for r in rows)
        at = y + (h - total) / 2 if mid else y + pad - 2
        assert total <= h - 8, f"{self.name}: '{head}' needs {total:.0f} of {h}"
        for text, s, weight, gap, indent, bullet in rows:
            at += gap + s * 1.36
            base = at - s * 0.38
            tx = x + w / 2 if align == "middle" else x + pad + indent
            if bullet:
                self.out.append(f'<rect fill="{colour}" x="{x + pad}" y="{base - s * 0.5:.1f}" width="8" height="8"/>')
            assert measure(text, s, weight) <= w - 2 * pad + 2, f"{self.name}: too wide: {text}"
            big = text == head and raised
            self.text(tx, base, text, s, weight, colour, align, raised if big else 0, side)

    def arrow(self, path, skin="umber", t=12, depth=7, head=22):
        """A thick arrow along straight horizontal and vertical runs."""
        left, right = [], []
        dirs = [((b[0] > a[0]) - (b[0] < a[0]), (b[1] > a[1]) - (b[1] < a[1])) for a, b in zip(path, path[1:])]
        for i, (px, py) in enumerate(path):
            d0, d1 = dirs[max(i - 1, 0)], dirs[min(i, len(dirs) - 1)]
            if i == len(path) - 1:
                px, py = px - d1[0] * head, py - d1[1] * head
            n0, n1 = (d0[1], -d0[0]), (d1[1], -d1[0])
            ox, oy = (n0[0] + n1[0], n0[1] + n1[1]) if d0 != d1 else n0
            left.append((px + ox * t / 2, py + oy * t / 2))
            right.append((px - ox * t / 2, py - oy * t / 2))
        dx, dy = dirs[-1]
        ex, ey = path[-1]
        bx, by = ex - dx * head, ey - dy * head
        tip = [(bx + dy * t * 1.25, by - dx * t * 1.25), (ex, ey), (bx - dy * t * 1.25, by + dx * t * 1.25)]
        self.solid(left + tip + right[::-1], skin, depth)

    def save(self):
        said = " ".join(self.words).replace("&", "&amp;").replace("<", "&lt;")
        svg = (
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 {self.h}" width="1200" height="{self.h}" role="img">'
            f"<title>{self.words[0]}</title><desc>{said}</desc>"
            f'<defs>{"".join(f"""<path id="{k}" d="{d}"/>""" for k, d in self.shapes.items() if d)}</defs>'
            f'<rect width="1200" height="{self.h}" fill="{PAPER}"/>{"".join(self.out)}</svg>\n'
        )
        io.open(HERE / f"{self.name}.svg", "w", encoding="utf8", newline="\n").write(svg)


def fmt(points):
    return " ".join(f"{x:g},{y:g}" for x, y in points)


def overview():
    p = Picture("overview", 440, "What happens when you type /athenyx")
    p.block(880, 34, 26, 26, "umber", depth=6)
    p.text(918, 55, "plain code", 20)
    p.block(1062, 34, 26, 26, "gold", depth=6)
    p.text(1100, 55, "the AI", 20)
    steps = [
        ("white", "You", "type /athenyx in the AI tool you already use"),
        ("umber", "1. Scan", "maps the project, marks risky lines, writes a reading list"),
        ("gold", "2. Review", "reads only those lines and writes down what it found"),
        ("umber", "3. Build", "checks every quote and throws out what it can't find"),
        ("green", "Report", "one page that opens in your browser"),
    ]
    for i, (skin, head, body) in enumerate(steps):
        x = 30 + i * 230
        p.block(x, 110, 182, 220, skin, head, [body], pad=18, depth=16)
        if i < 4:
            p.arrow([(x + 207, 220), (x + 229, 220)], "grey", t=12, head=16, depth=5)
    p.text(600, 398, "Code decides what to read and checks the result. The AI does the thinking in the middle.", 21, 500, INK, "middle")
    p.save()


def structure():
    p = Picture("structure", 700, "What is inside the athenyx-plugin folder")
    p.text(30, 112, "Labels for each AI tool", 21, 600)
    labels = [
        (".claude-plugin/", "Claude Code"),
        ("plugin.json", "Copilot, Codex and others"),
        (".antigravity-plugin/", "Google Antigravity"),
        ("gemini-extension.json", "Gemini CLI, with commands/"),
        ("package.json", "lets one npx command install it"),
    ]
    for i, (head, body) in enumerate(labels):
        p.block(30, 134 + i * 104, 290, 78, "white", head, [body], head_size=20, size=17, depth=11, pad=16)
    p.arrow([(352, 378), (404, 378)], "gold", t=22, head=30, depth=9)
    p.block(420, 90, 450, 560, "umber", "skills/athenyx/", ["This folder is the whole product."], depth=18, pad=24, head_size=28)
    inner = [
        ("gold", "SKILL.md", "The instruction sheet the AI reads.", 84),
        ("white", "scripts/", "The program: picks what to read, checks quotes, keeps the history, writes the report.", 106),
        ("white", "assets/", "The report page and its typeface.", 84),
        ("white", "references/", "Extra notes the AI may open.", 84),
    ]
    y = 200
    for skin, head, body, h in inner:
        p.block(444, y, 392, h, skin, head, [body], head_size=21, size=17, depth=9, pad=16)
        y += h + 24
    p.text(920, 112, "For the builders", 21, 600)
    side = [
        ("test/", "A small app with bugs planted on purpose, and the tests that must find them.", 144),
        (".github/", "Runs the tests on every change.", 104),
        ("docs/", "These pictures and the plain-words guide.", 104),
    ]
    y = 134
    for head, body, h in side:
        p.block(920, y, 246, h, "white", head, [body], head_size=20, size=17, depth=11, pad=16)
        y += h + 30
    p.save()


def reading_plan():
    p = Picture("reading-plan", 610, "Step 1, Scan: from the whole project to a short list", "Real numbers from the sample app in test/fixture. No AI is used for any of this.")
    steps = [
        ("23", "files in the project", "white"),
        ("22", "can be read. Secrets, images and lock files are skipped", "white"),
        ("60", "quick checks mark the lines worth a look", "umber"),
        ("5", "of nine specialists get a seat", "umber"),
        ("556", "lines, in 18 files, go to the AI", "gold"),
    ]
    for i, (number, words, skin) in enumerate(steps):
        x, y, w = 30 + i * 60, 124 + i * 90, 1130 - i * 120
        p.block(x, y, w, 66, skin, depth=14)
        colour, side = SKIN[skin][3:]
        p.text(x + 26, y + 49, number, 44, 800, colour, "start", 4, side)
        p.text(x + 26 + measure(number, 44, 800) + 22, y + 42, words, 23, 500, colour)
    p.text(600, 594, "At most 900 lines for quick, 2,200 for standard, 4,500 for deep.", 19, 400, SOFT, "middle")
    p.save()


def specialists():
    p = Picture("specialists", 730, "Nine specialists, one AI", "Each specialist is a checklist: what to look for, and what not to complain about.")
    names = ["Architecture", "Security", "Data integrity", "Reliability", "Testing", "Product & UX", "DevOps", "Algorithms", "Code quality", "AI/ML, if used"]
    for i, name in enumerate(names):
        x, y = 30 + (i % 5) * 232, 124 + (i // 5) * 84
        p.block(x, y, 200, 54, "white" if i < 9 else "grey", name, head_size=20, depth=11, align="middle", pad=8, mid=True)
    p.arrow([(600, 290), (600, 350)], "gold", t=24, head=30, depth=9)
    p.block(400, 362, 400, 128, "gold", "One AI", ["reads the code once, with every seated checklist in hand"], depth=18, align="middle", head_size=34, raised=4, size=20, mid=True)
    p.arrow([(600, 516), (600, 566)], "gold", t=24, head=30, depth=9)
    p.block(450, 578, 300, 88, "umber", "One list", ["each finding has one owner"], depth=14, align="middle", mid=True, head_size=24)
    p.block(30, 362, 326, 304, "white", "Example: Security", ["*Looks for", "Does the code check that you own the thing you are changing?", "*Does not flag", "Theory with no way in for an attacker."], head_size=23, size=18)
    p.block(844, 362, 326, 304, "white", "Who gets a seat?", ["Plain code decides, from", "- the risky lines it found", "- words in your request", "- your tech and the kind of review", "Usually three to five of nine."], head_size=23, size=18)
    p.save()


def arbiter():
    p = Picture("arbiter", 640, "Step 3, Build: a fact-checker made of plain code", "A real test. One honest finding and one made-up finding go in.")
    p.block(30, 130, 300, 188, "white", "Finding A", ["Deleting an expense has no ownership check.", "*The AI says: line 25"], head_size=24)
    p.block(30, 378, 300, 188, "white", "Finding B", ["A made-up claim, quoting code that isn't in the file.", "*The AI says: line 3"], head_size=24)
    p.arrow([(356, 224), (402, 224)], "grey", t=16, head=24)
    p.arrow([(356, 472), (402, 472)], "grey", t=16, head=24)
    p.block(414, 130, 376, 436, "umber", "Evidence Arbiter", [
        "*1. Is the file real and allowed?", "Inside the project, not a secret.",
        "*2. Is the quote really there?", "At that line, close by, or in exactly one other place.",
        "*3. Copy the code from the file", "The AI's own copy is never used.",
        "*4. Apply the house rules", "Merge repeats, keep the top 15.",
    ], depth=18, size=18, head_size=28)
    p.arrow([(820, 224), (866, 224)], "green", t=16, head=24)
    p.arrow([(820, 472), (866, 472)], "red", t=16, head=24)
    p.block(878, 130, 292, 188, "green", "Kept", ["The quote was there, on line 29. The line number was corrected."], head_size=40, raised=5)
    p.block(878, 378, 292, 188, "red", "Dropped", ["Quote not found. The AI may fix it once. If it can't, it's out."], head_size=40, raised=5)
    p.text(600, 622, "So a finding that quotes invented code never reaches your report.", 21, 500, INK, "middle")
    p.save()


def lifecycle():
    p = Picture("finding-lifecycle", 640, "The life of one finding", "Every finding keeps its number, such as ATX-001, for good.")
    kw = dict(align="middle", mid=True, head_size=27, raised=3, size=18)
    p.arrow([(150, 264), (150, 170), (438, 170)], "grey", t=14, head=24)
    p.arrow([(150, 396), (150, 480), (438, 480)], "grey", t=14, head=24)
    p.block(30, 268, 250, 104, "red", "Open", ["found by a review"], **kw)
    p.arrow([(308, 320), (438, 320)], "grey", t=14, head=24)
    p.block(450, 118, 280, 104, "grey", "Dismissed", ["a false alarm"], **kw)
    p.block(450, 268, 280, 104, "orange", "In progress", ["you picked a fix"], **kw)
    p.block(450, 428, 280, 104, "blue", "Accepted", ["you'll live with it"], **kw)
    p.arrow([(758, 320), (888, 320)], "grey", t=14, head=24)
    p.text(822, 288, "re-check", 19, 500, INK, "middle")
    p.block(900, 268, 270, 104, "green", "Resolved", ["the code really changed"], **kw)
    p.arrow([(1040, 400), (1040, 596), (62, 596), (62, 398)], "red", t=14, head=24)
    p.solid([(300, 570), (900, 570), (900, 622), (300, 622)], "white", 9)
    p.text(600, 603, "Found again later? It reopens under the same number.", 20, 500, INK, "middle")
    p.save()


def release_gate():
    p = Picture("release-gate", 500, "Release check: the AI suggests, fixed rules decide", "The rules can only make the verdict stricter, never kinder.")
    kw = dict(depth=20, head_size=44, raised=5, size=21, pad=26)
    p.block(30, 128, 350, 262, "red", "No-Go", ["Always, when there is", "- an open critical finding", "- an open high finding that is a proven defect"], **kw)
    p.block(425, 128, 350, 262, "orange", "Conditional", ["At best, when", "- a high finding is open", "- the project has no automated tests"], **kw)
    p.block(820, 128, 350, 262, "green", "Go", ["Only when", "- no rule on the left applies", "- the AI also says Go"], **kw)
    p.text(600, 462, "It is advice. You decide whether to ship.", 22, 500, INK, "middle")
    p.save()


for draw in (overview, structure, reading_plan, specialists, arbiter, lifecycle, release_gate):
    draw()
