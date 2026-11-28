"""Refresh the built-in icon sheets with Python 3 and Pillow. Run from any directory."""

import argparse
import base64
import concurrent.futures
import hashlib
import io
import json
import math
from pathlib import Path
from urllib.parse import quote, urlsplit
from urllib.request import Request, urlopen
from xml.sax.saxutils import quoteattr

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
SIZE = 32
COLUMNS = 16
# Published by these sites in their homepage's icon link.
SITE_ICONS = {
    "ant.design": "https://gw.alipayobjects.com/zos/rmsportal/rlpTLlbMzTNYuZGGCVYM.png",
    "mtime.com": "https://general.mtime.cn/favicon.ico",
    "nlc.cn": "https://www.nlc.cn/template_resource/20186/img/favicon.ico",
    "segmentfault.com": "https://static.segmentfault.com/main_site_next/prod/favicon.ico",
    "tslang.cn": "https://www.tslang.cn/favicon-32x32.png",
}


def host_for(url):
    return urlsplit(url).hostname.lower().removeprefix("www.")


def load_icon(site_url, cache):
    host = host_for(site_url)
    cached = cache / (host + ".png")
    if cached.exists():
        with Image.open(cached) as icon:
            return icon.convert("RGBA")
    sources = []
    for domain in dict.fromkeys([urlsplit(site_url).hostname, host]):
        origin = quote("https://" + domain + "/", safe="")
        sources.append("https://t3.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON"
                       f"&fallback_opts=TYPE,SIZE,URL&url={origin}&size={SIZE}")
    sources.extend([f"https://{host}/favicon.ico", f"https://www.{host}/favicon.ico",
                    f"https://www.google.com/s2/favicons?domain={host}&sz={SIZE}"])
    if host in SITE_ICONS:
        sources.insert(0, SITE_ICONS[host])
    for source_url in sources:
        request = Request(source_url, headers={"User-Agent": "ComeCome favicon catalog", "Referer": site_url})
        try:
            with urlopen(request, timeout=7) as response:
                data = response.read(256 * 1024)
            with Image.open(io.BytesIO(data)) as source:
                icon = source.convert("RGBA")
                icon.thumbnail((SIZE, SIZE), Image.Resampling.LANCZOS)
                icon.save(cached)
                return icon
        except (OSError, ValueError):
            continue
    return None


def initial_icon(host):
    colors = ("#355883", "#485d67", "#655280", "#766044", "#425c57", "#754659")
    color = colors[hashlib.sha256(host.encode()).digest()[0] % len(colors)]
    icon = Image.new("RGBA", (SIZE, SIZE))
    draw = ImageDraw.Draw(icon)
    draw.rounded_rectangle((0, 0, SIZE - 1, SIZE - 1), radius=7, fill=color)
    draw.text((SIZE // 2, SIZE // 2), host[0].upper(), fill="white", anchor="mm",
              font=ImageFont.load_default(size=22))
    return icon


def write_sheet(name, available):
    sheet = Image.new("RGBA", (COLUMNS * SIZE, math.ceil(len(available) / COLUMNS) * SIZE))
    views = []
    for index, (host, icon) in enumerate(available):
        x, y = index % COLUMNS * SIZE, index // COLUMNS * SIZE
        sheet.alpha_composite(icon, (x + (SIZE - icon.width) // 2, y + (SIZE - icon.height) // 2))
        views.append(f'<view id={quoteattr(host)} viewBox="{x} {y} {SIZE} {SIZE}"/>')
    pixels = io.BytesIO()
    sheet.save(pixels, format="WEBP", quality=90, method=6)
    embedded = base64.b64encode(pixels.getvalue()).decode("ascii")
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{SIZE}" height="{SIZE}" '
           f'viewBox="0 0 {SIZE} {SIZE}">\n' + "\n".join(views)
           + f'\n<image width="{sheet.width}" height="{sheet.height}" '
             f'href="data:image/webp;base64,{embedded}"/>\n</svg>\n')
    content = svg.encode()
    (ROOT / f"public/site/{name}.svg").write_bytes(content)
    print(f"{name}: {len(available)} icons in {len(content)} bytes.")
    return hashlib.sha256(content).hexdigest()[:12]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path, help="Directory for downloaded favicon images")
    options = parser.parse_args()
    options.cache.mkdir(exist_ok=True, parents=True)
    preset = json.loads((ROOT / "src/preset.json").read_text())
    catalog = preset["data"]
    site_urls = {host_for(site["url"]): site["url"] for category in catalog
                 for group in category["groupList"] for site in group["siteList"]}
    local_hosts = {asset.stem for asset in (ROOT / "public/site").glob("*.*.svg")}
    hosts = sorted(set(site_urls) - local_hosts)
    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
        icons = list(pool.map(lambda host: load_icon(site_urls[host], options.cache), hosts))
    if hosts and all(icon is None for icon in icons):
        raise SystemExit("No icons available; the existing sheets were kept.")
    missing = [host for host, icon in zip(hosts, icons) if icon is None]
    available = [(host, icon if icon is not None else initial_icon(host))
                 for host, icon in zip(hosts, icons)]
    home_hosts = {host_for(site["url"]) for group in catalog[0]["groupList"][:preset["previewGroups"]]
                  for site in group["siteList"]}
    sheets = {
        "icons-home": [(host, icon) for host, icon in available if host in home_hosts],
        "icons-library": [(host, icon) for host, icon in available if host not in home_hosts],
    }
    lines = [
        "// Generated by scripts/build-favicon-atlas.py.",
        "/** @type {Map<string, string>} */",
        "export const bundledFaviconFiles = new Map()",
        "",
        "for (const host of [",
        *[f"  '{host}'," for host in sorted(local_hosts)],
        "])",
        "  bundledFaviconFiles.set(host, `/site/${host}.svg`)",
    ]
    for name, entries in sheets.items():
        if not entries:
            continue
        version = write_sheet(name, entries)
        lines.extend(["", "for (const host of [", *[f"  '{host}'," for host, _ in entries],
                      "])", f"  bundledFaviconFiles.set(host, `/site/{name}.svg?v={version}#${{host}}`)"])
    (ROOT / "src/utils/bundled-favicons.js").write_text("\n".join(lines) + "\n")
    if missing:
        print("Generated initial tiles:", ", ".join(missing))


if __name__ == "__main__":
    main()
