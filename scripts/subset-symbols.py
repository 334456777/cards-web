"""符号字体子集:♥♠♦♣★❦❧✓①→ 等若交给系统字体兜底,各平台字形与大小不一,iOS 还可能画成彩色 emoji;
+ − × · 若跟随正文,宋体、黑体与各字重又各是一个样子。这里把页面用到的符号合并成一个 symbols.woff2,全站共用。
收哪些字由 global.css 里 Site Symbols 的 unicode-range 决定;思源简体子集里没有的字也一并收入。

用法(由 subset-fonts.mjs 调用):python3 subset-symbols.py <仓库根> <用字文件> <输出 woff2>
取字顺序:思源黑体分片(与正文同源)优先,缺的再取 Noto Sans Symbols 2;
花饰与勾叉(U+2700–27BF)都取自后者,让 ✓ 与 ✗ 这样成对的符号笔画一致。
"""
import glob
import os
import re
import sys
import tempfile

from fontTools import merge, subset
from fontTools.ttLib import TTFont

root, chars_file, out = sys.argv[1:4]
src = os.path.join(root, "node_modules", "@fontsource")
sc = os.path.join(src, "noto-sans-sc", "files")
base = TTFont(os.path.join(sc, "noto-sans-sc-chinese-simplified-400-normal.woff2")).getBestCmap()
with open(chars_file, encoding="utf-8") as f:
    used = {ord(c) for c in f.read()}
with open(os.path.join(root, "src", "styles", "global.css"), encoding="utf-8") as f:
    spec = re.search(r'@font-face \{ font-family: "Site Symbols";[^}]*unicode-range: ([^;]+);', f.read()).group(1)
ranges = [(int(a, 16), int(b or a, 16)) for a, b in re.findall(r"U\+([0-9A-Fa-f]+)(?:-([0-9A-Fa-f]+))?", spec)]
need = {c for c in used if c not in base or any(a <= c <= b for a, b in ranges)}

sources = sorted(glob.glob(os.path.join(sc, "noto-sans-sc-[0-9]*-400-normal.woff2")))
sources.append(os.path.join(src, "noto-sans-symbols-2", "files", "noto-sans-symbols-2-symbols-400-normal.woff2"))

left, parts = set(need), []
with tempfile.TemporaryDirectory() as tmp:
    for path in sources:
        font = TTFont(path)
        take = left & set(font.getBestCmap())
        if path != sources[-1]:
            take = {c for c in take if not 0x2700 <= c <= 0x27BF}
        if not take:
            continue
        opts = subset.Options(layout_features=[], hinting=False, notdef_outline=True)
        s = subset.Subsetter(opts)
        s.populate(unicodes=take)
        s.subset(font)
        font.flavor = None
        part = os.path.join(tmp, f"{len(parts)}.ttf")
        font.save(part)
        parts.append(part)
        left -= take
    if left:
        sys.exit("✗ 没有字体覆盖这些字符: " + "".join(map(chr, sorted(left))))
    merged = merge.Merger().merge(parts)
    merged.flavor = "woff2"
    merged.save(out)
print(f"  symbols: {len(need)} 个符号 → {os.path.getsize(out) / 1024:.1f}KB  {''.join(map(chr, sorted(need)))}")
