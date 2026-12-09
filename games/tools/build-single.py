#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把多文件版尖塔双代打包成单文件 HTML。

用法：
    python tools/build-single.py [输出路径]

默认输出到上级目录的 尖塔双代.html（即 C:/.../小游戏/尖塔双代.html），
也就是那个 2MB 的单文件版本。目录版更新后重新跑一次即可同步全部改动。

规则：
  - <link rel="stylesheet" href="css/x.css?v=...">  -> <style id="...">…</style>
  - <script id="s-x" src="js/x.js?v=..."></script>   -> <script id="s-x">…</script>
  - 内联内容统一为 LF 后整体按 CRLF 输出，保持 Windows 项目既有格式
  - 资源自包含：目录版 CSS 无 url()、JS 无外部依赖，因此无需改写路径
"""
import io
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENTRY = os.path.join(ROOT, "尖塔双代.html")
DEFAULT_OUT = os.path.join(os.path.dirname(ROOT), "尖塔双代.html")


def read_text(path):
    """读取为文本，换行统一成 \n。"""
    with io.open(path, encoding="utf-8") as f:
        return f.read().replace("\r\n", "\n")


def safe_inline(text, closing):
    if closing in text:
        raise SystemExit("内联内容包含 %s 字面量，需要转义处理：%s" % (closing, closing))


def main():
    out_path = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_OUT
    html = read_text(ENTRY)
    stats = {"css": 0, "js": 0}

    def css_repl(m):
        style_id, href = m.group(1), m.group(2)
        rel = href.split("?")[0]
        body = read_text(os.path.join(ROOT, rel))
        safe_inline(body, "</style")
        stats["css"] += 1
        id_attr = ' id="%s"' % style_id if style_id else ""
        return "<style%s>\n%s\n</style>" % (id_attr, body)

    def js_repl(m):
        script_id, src = m.group(1), m.group(2)
        rel = src.split("?")[0]
        body = read_text(os.path.join(ROOT, rel))
        safe_inline(body, "</script")
        stats["js"] += 1
        return '<script id="%s">\n%s\n</script>' % (script_id, body)

    html, n_css = re.subn(
        r'<link(?: id="([^"]*)")? rel="stylesheet" href="([^"]+)">', css_repl, html
    )
    html, n_js = re.subn(
        r'<script id="([^"]*)" src="([^"]+)"></script>', js_repl, html
    )

    leftover = re.findall(r'<script[^>]*\ssrc="[^"]+"', html) + re.findall(
        r'<link[^>]*\shref="(?!data:|https?://|#)[^"]+"', html
    )
    if leftover:
        raise SystemExit("仍有未内联的资源标签：%s" % leftover[:5])

    with io.open(out_path, "w", encoding="utf-8", newline="\r\n") as f:
        f.write(html)

    size = os.path.getsize(out_path)
    print("已生成 %s" % out_path)
    print("  内联 CSS %d 个、JS %d 个（校验计数 %d/%d）" % (stats["css"], stats["js"], n_css, n_js))
    print("  大小 %.2f MB，行数 %d" % (size / 1024.0 / 1024.0, html.count("\n") + 1))


if __name__ == "__main__":
    main()
