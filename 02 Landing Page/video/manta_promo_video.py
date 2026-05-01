from __future__ import annotations

import math
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets" / "generated"
OUT = ROOT / "video" / "manta-promo-10s.mp4"

W, H = 1920, 1080
FPS = 30
DURATION_SECONDS = 10
TOTAL_FRAMES = FPS * DURATION_SECONDS

FONT_REG = "/System/Library/Fonts/Supplemental/Arial.ttf"
FONT_BOLD = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
FONT_BLACK = "/System/Library/Fonts/Supplemental/Arial Black.ttf"

INK = (238, 253, 255)
MUTED = (184, 220, 230)
CYAN = (35, 246, 255)
CORAL = (255, 88, 104)
NAVY = (2, 13, 22)
_COVER_CACHE: dict[tuple[str, int, int, float], Image.Image] = {}
_GRADIENT_CACHE: dict[tuple[int, int, int, int, int], Image.Image] = {}


def font(size: int, weight: str = "reg") -> ImageFont.FreeTypeFont:
    path = {"reg": FONT_REG, "bold": FONT_BOLD, "black": FONT_BLACK}[weight]
    return ImageFont.truetype(path, size=size)


def ease_out(t: float) -> float:
    return 1 - (1 - t) ** 3


def ease_in_out(t: float) -> float:
    return 0.5 - 0.5 * math.cos(math.pi * t)


def clamp01(v: float) -> float:
    return max(0.0, min(1.0, v))


def scene_t(frame: int, start: float, end: float) -> float:
    return clamp01((frame / FPS - start) / (end - start))


def fit_cover(path: Path, size: tuple[int, int], scale_boost: float = 1.0) -> Image.Image:
    im = Image.open(path).convert("RGB")
    iw, ih = im.size
    sw, sh = size
    scale = max(sw / iw, sh / ih) * scale_boost
    nw, nh = int(iw * scale), int(ih * scale)
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    return im.crop(((nw - sw) // 2, (nh - sh) // 2, (nw + sw) // 2, (nh + sh) // 2))


def cached_cover(name: str, size: tuple[int, int] = (W, H), scale_boost: float = 1.0) -> Image.Image:
    key = (name, size[0], size[1], round(scale_boost, 3))
    if key not in _COVER_CACHE:
        _COVER_CACHE[key] = fit_cover(ASSETS / name, size, scale_boost).convert("RGBA")
    return _COVER_CACHE[key].copy()


def fit_inside(path: Path, size: tuple[int, int]) -> Image.Image:
    im = Image.open(path).convert("RGBA")
    im.thumbnail(size, Image.Resampling.LANCZOS)
    return im


def draw_text(
    draw: ImageDraw.ImageDraw,
    xy: tuple[int, int],
    text: str,
    fnt: ImageFont.FreeTypeFont,
    fill: tuple[int, int, int] = INK,
    anchor: str | None = None,
) -> None:
    draw.text(xy, text, font=fnt, fill=fill, anchor=anchor)


def wrap_lines(text: str, fnt: ImageFont.FreeTypeFont, max_w: int) -> list[str]:
    words = text.split()
    lines: list[str] = []
    line = ""
    dummy = ImageDraw.Draw(Image.new("RGB", (10, 10)))
    for word in words:
        test = word if not line else f"{line} {word}"
        if dummy.textbbox((0, 0), test, font=fnt)[2] <= max_w:
            line = test
        else:
            if line:
                lines.append(line)
            line = word
    if line:
        lines.append(line)
    return lines


def draw_wrapped(
    draw: ImageDraw.ImageDraw,
    xy: tuple[int, int],
    text: str,
    fnt: ImageFont.FreeTypeFont,
    fill: tuple[int, int, int],
    max_w: int,
    line_gap: int = 8,
) -> None:
    x, y = xy
    for line in wrap_lines(text, fnt, max_w):
        draw.text((x, y), line, font=fnt, fill=fill)
        y += fnt.size + line_gap


def overlay_gradient(base: Image.Image, left_alpha: int = 230, right_alpha: int = 40, bottom_alpha: int = 80) -> None:
    key = (base.width, base.height, left_alpha, right_alpha, bottom_alpha)
    if key not in _GRADIENT_CACHE:
        x = np.linspace(left_alpha, right_alpha, base.width, dtype=np.float32)[None, :]
        y = np.arange(base.height, dtype=np.float32)[:, None]
        bottom = np.clip((y - base.height * 0.65) / (base.height * 0.35), 0, 1) * bottom_alpha
        alpha = np.clip(x + bottom, 0, 255).astype(np.uint8)
        arr = np.zeros((base.height, base.width, 4), dtype=np.uint8)
        arr[..., 0] = NAVY[0]
        arr[..., 1] = NAVY[1]
        arr[..., 2] = NAVY[2]
        arr[..., 3] = alpha
        _GRADIENT_CACHE[key] = Image.fromarray(arr, "RGBA")
    base.alpha_composite(_GRADIENT_CACHE[key])


def rgba_rect(
    im: Image.Image,
    xy: tuple[int, int, int, int],
    radius: int,
    fill: tuple[int, int, int, int],
    outline: tuple[int, int, int, int] | None = None,
    width: int = 1,
) -> None:
    layer = Image.new("RGBA", im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.rounded_rectangle(xy, radius=radius, fill=fill, outline=outline, width=width)
    im.alpha_composite(layer)


def cyan_lines(im: Image.Image, frame: int, density: int = 260, alpha: int = 120) -> None:
    layer = Image.new("RGBA", im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    offset = (frame * 10) % density
    for x in range(-W, W * 2, density):
        xx = x + offset
        d.line((xx, -80, xx - 660, H + 80), fill=(*CYAN, alpha), width=3)
    layer = layer.filter(ImageFilter.GaussianBlur(0.25))
    im.alpha_composite(layer)


def motion_bar(im: Image.Image, frame: int, y: int, color: tuple[int, int, int] = CYAN) -> None:
    layer = Image.new("RGBA", im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    head = int((frame * 22) % (W + 500)) - 300
    d.line((head - 260, y, head, y), fill=(*color, 210), width=5)
    d.line((head + 30, y + 12, head + 220, y + 12), fill=(*color, 90), width=2)
    layer = layer.filter(ImageFilter.GaussianBlur(0.4))
    im.alpha_composite(layer)


def title_block(
    im: Image.Image,
    title: str,
    subtitle: str,
    kicker: str,
    x: int = 110,
    y: int = 270,
    max_w: int = 840,
) -> None:
    d = ImageDraw.Draw(im)
    d.line((x, y - 28, x + 96, y - 28), fill=CYAN, width=5)
    d.text((x + 118, y - 42), kicker, font=font(24, "black"), fill=CYAN)
    draw_wrapped(d, (x, y + 20), title, font(86, "black"), INK, max_w, 0)
    draw_wrapped(d, (x, y + 250), subtitle, font(32, "reg"), MUTED, 690, 12)


def scene_hero(frame: int) -> Image.Image:
    t = scene_t(frame, 0, 2.1)
    bg = cached_cover("manta-hero-desktop.png", (W, H), 1.1)
    overlay_gradient(bg, 240, 45, 110)
    cyan_lines(bg, frame, alpha=115)
    d = ImageDraw.Draw(bg)
    d.ellipse((106, 82, 158, 134), outline=CYAN, width=4)
    d.text((176, 94), "MANTA ROBOTICS", font=font(31, "black"), fill=INK)
    title_block(
        bg,
        "Your autonomous swim companion.",
        "Follow. Film. Pace. Guide. Built for open water.",
        "OPEN-WATER ROBOTICS",
        x=110,
        y=300,
    )
    rgba_rect(bg, (112, 840, 394, 910), 36, (*CYAN, 240))
    d.text((156, 862), "JOIN EARLY ACCESS", font=font(24, "black"), fill=(0, 19, 28))
    return bg


def scene_how_it_works(frame: int) -> Image.Image:
    t = scene_t(frame, 2.1, 4.0)
    bg = Image.new("RGBA", (W, H), (2, 13, 22, 255))
    water = cached_cover("manta-wide-banner.png", (W, H), 1.2)
    water = ImageEnhance.Brightness(water).enhance(0.65)
    water = ImageEnhance.Color(water).enhance(1.15)
    bg.alpha_composite(water)
    overlay_gradient(bg, 245, 100, 90)
    cyan_lines(bg, frame, density=310, alpha=80)
    d = ImageDraw.Draw(bg)
    d.text((110, 116), "HOW IT WORKS", font=font(26, "black"), fill=CYAN)
    d.text((110, 170), "Plan it. Drop it. Swim.", font=font(76, "black"), fill=INK)
    steps = [
        ("01", "Set route + mode", "Choose Training or Capture in the app."),
        ("02", "Place Manta in water", "The robot locks onto you and starts moving."),
        ("03", "Swim with the line", "Manta leads, follows, films, and records."),
    ]
    for i, (num, head, body) in enumerate(steps):
        x = 110 + i * 560
        yy = 420
        pulse = math.sin((t * 2 + i * 0.6) * math.pi) * 0.5 + 0.5
        rgba_rect(bg, (x, yy, x + 470, yy + 360), 30, (238, 253, 255, 18), (35, 246, 255, int(85 + 70 * pulse)), 2)
        d.text((x + 34, yy + 34), num, font=font(30, "black"), fill=CYAN)
        d.text((x + 34, yy + 152), head, font=font(38, "black"), fill=INK)
        draw_wrapped(d, (x + 34, yy + 214), body, font(25, "reg"), MUTED, 380, 10)
    motion_bar(bg, frame, 880)
    return bg


def mode_scene(frame: int, start: float, end: float, asset: str, title: str, body: str) -> Image.Image:
    t = scene_t(frame, start, end)
    bg = cached_cover(asset, (W, H), 1.08)
    overlay_gradient(bg, 235, 60, 120)
    cyan_lines(bg, frame, density=330, alpha=70)
    d = ImageDraw.Draw(bg)
    d.text((110, 114), title.upper(), font=font(30, "black"), fill=CYAN)
    d.text((110, 168), title, font=font(92, "black"), fill=INK)
    draw_wrapped(d, (110, 300), body, font(33, "reg"), MUTED, 760, 12)
    tags = ["Route guidance", "Pace goals", "Auto review"] if "Training" in title else ["Follow filming", "Multi-angle shots", "Share-ready clips"]
    for i, tag in enumerate(tags):
        x = 110 + i * 275
        rgba_rect(bg, (x, 782, x + 238, 844), 31, (238, 253, 255, 24), (238, 253, 255, 82), 1)
        d.text((x + 28, 802), tag, font=font(21, "bold"), fill=INK)
    motion_bar(bg, frame, 902, CORAL if "Capture" in title else CYAN)
    return bg


def scene_close(frame: int) -> Image.Image:
    t = scene_t(frame, 8.4, 10.0)
    bg = cached_cover("manta-product-closeup.png", (W, H), 1.1)
    overlay_gradient(bg, 245, 70, 140)
    cyan_lines(bg, frame, density=260, alpha=95)
    d = ImageDraw.Draw(bg)
    d.text((110, 106), "MANTA ROBOTICS", font=font(33, "black"), fill=INK)
    d.text((110, 292), "Built for open water.", font=font(96, "black"), fill=INK)
    draw_wrapped(d, (110, 430), "A smarter way to train, record, and explore.", font(36, "reg"), MUTED, 760, 12)
    rgba_rect(bg, (110, 760, 650, 840), 40, (238, 253, 255, 230))
    d.text((148, 783), "your.email@example.com", font=font(27, "reg"), fill=(108, 145, 154))
    rgba_rect(bg, (674, 760, 950, 840), 40, (*CYAN, 245))
    d.text((724, 784), "JOIN EARLY ACCESS", font=font(24, "black"), fill=(0, 19, 28))
    return bg


def frame_image(frame: int) -> Image.Image:
    seconds = frame / FPS
    if seconds < 2.1:
        im = scene_hero(frame)
    elif seconds < 4.0:
        im = scene_how_it_works(frame)
    elif seconds < 6.2:
        im = mode_scene(
            frame,
            4.0,
            6.2,
            "manta-training-mode-fixed.png",
            "Training Mode",
            "Set a route. Hold a pace. Review your swim after every session.",
        )
    elif seconds < 8.4:
        im = mode_scene(
            frame,
            6.2,
            8.4,
            "manta-capture-mode.png",
            "Capture Mode",
            "Let Manta follow beside you and create cinematic swim footage.",
        )
    else:
        im = scene_close(frame)

    # Quick tech flash at scene boundaries.
    for boundary in [2.1, 4.0, 6.2, 8.4]:
        dist = abs(seconds - boundary)
        if dist < 0.12:
            alpha = int((1 - dist / 0.12) * 90)
            flash = Image.new("RGBA", (W, H), (*CYAN, alpha))
            im.alpha_composite(flash)
    return im.convert("RGB")


def main() -> None:
    OUT.parent.mkdir(parents=True, exist_ok=True)
    fourcc = cv2.VideoWriter_fourcc(*"mp4v")
    writer = cv2.VideoWriter(str(OUT), fourcc, FPS, (W, H))
    if not writer.isOpened():
        raise RuntimeError("OpenCV VideoWriter could not open the output file.")

    for frame in range(TOTAL_FRAMES):
        pil = frame_image(frame)
        arr = cv2.cvtColor(np.array(pil), cv2.COLOR_RGB2BGR)
        writer.write(arr)
        if frame % 30 == 0:
            print(f"rendered frame {frame}/{TOTAL_FRAMES}")

    writer.release()
    print(f"saved {OUT}")


if __name__ == "__main__":
    main()
