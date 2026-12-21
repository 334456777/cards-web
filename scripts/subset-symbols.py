"""符号字体子集:♥♠♦♣★❦❧✓①→ 等不在 @fontsource 的 chinese-simplified 文件里,若交给系统字体兜底,
各平台字形与大小不一,iOS 还可能画成彩色 emoji。这里把页面用到的符号合并成一个 symbols.woff2。

用法(由 subset-fonts.mjs 调用):python3 subset-symbols.py <仓库根> <用字文件> <输出 woff2>
取字顺序:思源黑体分片(与正文同源)优先,缺的再取 Noto Sans Symbols 2。
"""
import glob
import os
import sys
import tempfile

from fontTools import merge, subset
from fontTools.ttLib import TTFont

root, chars_file, out = sys.argv[1:4]
src = os.path.join(root, "node_modules", "@fontsource")
sc = os.path.join(src, "noto-sans-sc", "files")
base = TTFont(os.path.join(sc, "noto-sans-sc-chinese-simplified-400-normal.woff2")).getBestCmap()
with open(chars_file, encoding="utf-8") as f:
    need = {ord(c) for c in f.read()} - set(base)

sources = sorted(glob.glob(os.path.join(sc, "noto-sans-sc-[0-9]*-400-normal.woff2")))
sources.append(os.path.join(src, "noto-sans-symbols-2", "files", "noto-sans-symbols-2-symbols-400-normal.woff2"))

left, parts = set(need), []
with tempfile.TemporaryDirectory() as tmp:
    for path in sources:
        font = TTFont(path)
        take = left & set(font.getBestCmap())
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
