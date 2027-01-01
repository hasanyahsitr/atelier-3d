#!/usr/bin/env python3
"""Generate crisp alpha-composited apple-touch-icon.png (180x180) and og-image.png (1200x630)."""
from io import BytesIO
from pathlib import Path
from urllib.request import Request, urlopen

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
THUMB_BASE = (
    "https://huggingface.co/datasets/codepawl/simready-glb/resolve/"
    "c8164c030c555b1fac02f4c4eebecb28e028d4d4/thumbs/"
)
THUMB_IDS = [
    ("engineAssembly_v8_engine_a01", "V8 Engine A01"),
    ("ultrasound_b01", "Ultrasound B01"),
    ("powerTool_welding_station_a01", "Welding Station"),
    ("airSystem_compressor_a01", "Air Compressor"),
]

FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FONT_REG = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FONT_MONO = "/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf"


def draw_a_prism(base: Image.Image, ox: float, oy: float, size: float, fg: tuple[int, int, int]):
    """Alpha-composite the ATELIER 3D architectural A-prism monogram cleanly."""
    s = size / 28.0

    def p(x: float, y: float) -> tuple[float, float]:
        return (ox + x * s, oy + y * s)

    # Mid-tone right facet composited cleanly
    mid = Image.new("RGBA", base.size, (0, 0, 0, 0))
    ImageDraw.Draw(mid).polygon(
        [p(14, 2.5), p(24, 24.5), p(18.8, 24.5), p(14, 13.6)],
        fill=fg + (88,),
    )
    base.alpha_composite(mid)

    # Solid left facet + crossbar plane
    solid = Image.new("RGBA", base.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(solid)
    sd.polygon([p(14, 2.5), p(4, 24.5), p(9.2, 24.5), p(14, 13.6)], fill=fg + (255,))
    sd.polygon([p(9.6, 18.8), p(14, 16.4), p(18.4, 18.8), p(14, 21.2)], fill=fg + (255,))
    base.alpha_composite(solid)


def build_apple_touch_icon():
    size = 180
    scale = 4
    canvas = Image.new("RGBA", (size * scale, size * scale), (245, 244, 240, 255))
    frame = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    ImageDraw.Draw(frame).rounded_rectangle(
        [8 * scale, 8 * scale, (size - 8) * scale, (size - 8) * scale],
        radius=28 * scale,
        outline=(221, 218, 210, 255),
        width=2 * scale,
    )
    canvas.alpha_composite(frame)
    draw_a_prism(canvas, 36 * scale, 35 * scale, 108 * scale, (20, 21, 24))
    out = canvas.resize((size, size), Image.Resampling.LANCZOS).convert("RGB")
    out.save(PUBLIC / "apple-touch-icon.png", "PNG", optimize=True)
    print("Saved apple-touch-icon.png")


def fetch_thumb(asset_id: str) -> Image.Image:
    url = f"{THUMB_BASE}{asset_id}.webp"
    req = Request(url, headers={"User-Agent": "ATELIER3D-OG-Builder/1.0"})
    with urlopen(req, timeout=20) as resp:
        raw = resp.read()
    return Image.open(BytesIO(raw)).convert("RGBA")


def build_og_image():
    W, H = 1200, 630
    ink = (20, 21, 24)
    ink_sec = (78, 82, 90, 255)
    ink_muted = (108, 112, 122, 255)
    border = (224, 221, 213, 255)

    canvas = Image.new("RGBA", (W, H), (245, 244, 240, 255))

    # Subtle architectural drafting grid on its own composited layer
    grid_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grid_layer)
    for x in range(0, W + 1, 45):
        gd.line([(x, 0), (x, H)], fill=(20, 21, 24, 14), width=1)
    for y in range(0, H + 1, 45):
        gd.line([(0, y), (W, y)], fill=(20, 21, 24, 14), width=1)
    gd.rectangle([20, 20, W - 20, H - 20], outline=(20, 21, 24, 26), width=1)
    canvas.alpha_composite(grid_layer)

    # High-res logo badge on left
    logo_hi = Image.new("RGBA", (176, 176), (0, 0, 0, 0))
    ImageDraw.Draw(logo_hi).rounded_rectangle(
        [2, 2, 173, 173],
        radius=26,
        fill=(255, 255, 255, 255),
        outline=(221, 218, 210, 255),
        width=4,
    )
    draw_a_prism(logo_hi, 32, 30, 112, ink)
    logo_badge = logo_hi.resize((44, 44), Image.Resampling.LANCZOS)
    canvas.alpha_composite(logo_badge, (66, 68))

    draw = ImageDraw.Draw(canvas)
    f_brand = ImageFont.truetype(FONT_BOLD, 24)
    f_badge = ImageFont.truetype(FONT_MONO, 13)
    f_title = ImageFont.truetype(FONT_BOLD, 44)
    f_sub = ImageFont.truetype(FONT_REG, 19)
    f_pill = ImageFont.truetype(FONT_MONO, 14)
    f_url = ImageFont.truetype(FONT_MONO, 17)
    f_caption = ImageFont.truetype(FONT_MONO, 12)
    f_attr = ImageFont.truetype(FONT_MONO, 11)

    draw.text((124, 76), "ATELIER", fill=ink + (255,), font=f_brand)
    draw.rounded_rectangle(
        [254, 78, 290, 102],
        radius=4,
        outline=(201, 198, 190, 255),
        fill=(255, 255, 255, 255),
        width=1,
    )
    draw.text((263, 83), "3D", fill=ink + (255,), font=f_badge)

    draw.text((66, 176), "3.285 Fiziksel", fill=ink + (255,), font=f_title)
    draw.text((66, 230), "Doğruluklu", fill=ink + (255,), font=f_title)
    draw.text((66, 284), "3D Model.", fill=ink + (255,), font=f_title)

    draw.text((66, 360), "Tarayıcıda canlı WebGL inceleme,", fill=ink_sec, font=f_sub)
    draw.text((66, 389), "GLB & OpenUSD indirme · CC BY 4.0", fill=ink_sec, font=f_sub)

    pills = ["2.428 Canlı 3D", "12 Disiplin", "Ücretsiz"]
    px, py = 66, 448
    for label in pills:
        bbox = draw.textbbox((0, 0), label, font=f_pill)
        tw = bbox[2] - bbox[0]
        pw = tw + 24
        draw.rounded_rectangle(
            [px, py, px + pw, py + 32],
            radius=5,
            fill=(255, 255, 255, 255),
            outline=(209, 206, 198, 255),
            width=1,
        )
        draw.text((px + 12, py + 8), label, fill=ink + (255,), font=f_pill)
        px += pw + 10

    draw.line([(66, 526), (528, 526)], fill=(217, 214, 206, 255), width=1)
    draw.text((66, 545), "atelier.hasanyahsi.com", fill=ink_muted, font=f_url)

    # Right column: soft alpha-composited shadows + sunlit white studio plinth cards
    gx0, gy0 = 584, 66
    card_w, card_h = 266, 240
    gap = 18

    shadow_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    shd = ImageDraw.Draw(shadow_layer)
    for idx in range(4):
        cx = gx0 + (idx % 2) * (card_w + gap)
        cy = gy0 + (idx // 2) * (card_h + gap)
        shd.rounded_rectangle(
            [cx, cy + 4, cx + card_w, cy + card_h + 6],
            radius=10,
            fill=(20, 21, 24, 15),
        )
    canvas.alpha_composite(shadow_layer)

    draw = ImageDraw.Draw(canvas)
    for idx, (asset_id, caption) in enumerate(THUMB_IDS):
        cx = gx0 + (idx % 2) * (card_w + gap)
        cy = gy0 + (idx // 2) * (card_h + gap)

        draw.rounded_rectangle(
            [cx, cy, cx + card_w, cy + card_h],
            radius=10,
            fill=(255, 255, 255, 255),
            outline=border,
            width=1,
        )
        draw.ellipse([cx + 16, cy + card_h - 24, cx + 22, cy + card_h - 18], fill=ink + (255,))
        draw.text((cx + 30, cy + card_h - 28), f"GLB · {caption}", fill=ink_muted, font=f_caption)

        try:
            thumb = fetch_thumb(asset_id)
            bbox = thumb.getbbox()
            if bbox:
                thumb = thumb.crop(bbox)
            max_w, max_h = card_w - 46, card_h - 64
            thumb.thumbnail((max_w, max_h), Image.Resampling.LANCZOS)
            tx = cx + (card_w - thumb.width) // 2
            ty = cy + 16 + (max_h - thumb.height) // 2
            canvas.alpha_composite(thumb, (tx, ty))
        except Exception as exc:
            print(f"WARN: failed to fetch {asset_id}: {exc}")

    draw.text(
        (gx0, 586),
        "Source: NVIDIA SimReady Assets (CC BY 4.0) · codepawl/simready-glb",
        fill=ink_muted,
        font=f_attr,
    )

    out = canvas.convert("RGB")
    out.save(PUBLIC / "og-image.png", "PNG", optimize=True)
    print("Saved og-image.png", out.size)


if __name__ == "__main__":
    build_apple_touch_icon()
    build_og_image()
