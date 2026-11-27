"""Extract workspaces' logo grids and main marks from the supplied sheets."""

import argparse
import json
from datetime import datetime
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter


KITS = ("coss", "align", "daisy", "heroui")
SIZE, CONTENT = 128, 104
SHEET_SIZE = (1312, 1199)
LINGXI_ROWS = (
    ([307, 447, 579, 709, 841, 970, 1100, 1230], 220, 310),
    ([308, 447, 579, 711, 841, 971, 1100, 1232], 445, 535),
    ([311, 449, 581, 711, 844, 974, 1104, 1234], 668, 764),
    ([315, 451, 587, 718, 849, 981, 1109, 1237], 890, 982),
)
GRAPHIC_COLUMNS = (
    [116, 269, 420, 568], [754, 907, 1058, 1205],
    [117, 270, 420, 568], [757, 911, 1062, 1207],
)
GRAPHIC_ROWS = ((195, 311), (349, 464), (671, 789), (818, 934))
PRIMARY_BOXES = (
    (60, 192, 163, 295), (57, 434, 166, 539),
    (56, 674, 166, 778), (60, 917, 160, 1008),
)


def matte_crop(source, bounds, soft_petals, opaque_badge):
    crop = np.asarray(source.crop(bounds), dtype=np.float32)
    height, width = crop.shape[:2]
    y, x = np.mgrid[0:height, 0:width].astype(np.float32)
    x, y = x / (width - 1) - .5, y / (height - 1) - .5
    surface = np.stack((np.ones_like(x), x, y, x * y), axis=-1)
    margin = (np.abs(x) >= .46) | (np.abs(y) >= .46)
    # Fit the card's local background from its outside margin.
    samples, colors = surface[margin], crop[margin]
    for _ in range(3):
        fit = np.linalg.lstsq(samples, colors, rcond=None)[0]
        error = np.linalg.norm(samples @ fit - colors, axis=-1)
        inliers = error <= max(2, np.percentile(error, 84))
        samples, colors = samples[inliers], colors[inliers]
    background = np.clip(surface @ fit, 0, 255)
    difference = crop - background
    distance = np.linalg.norm(difference, axis=-1)

    # Reject the diffuse poster shadow, then retain the rim around each mark.
    threshold = 14 if soft_petals else 22
    silhouette = Image.fromarray(np.uint8(distance >= threshold) * 255).filter(ImageFilter.MedianFilter(3))
    support = np.asarray(silhouette.filter(ImageFilter.MaxFilter(5))) > 0
    interior = np.asarray(silhouette.filter(ImageFilter.MinFilter(5))) > 0
    strength = np.where(difference >= 0, 255 - background, background)
    minimum_alpha = np.max(np.abs(difference) / np.maximum(strength, 1), axis=-1)
    coverage = np.clip((distance - (5 if soft_petals else 8)) / 15, 0, 1)
    alpha = np.where(support, np.minimum(coverage, np.clip(minimum_alpha * 1.65, 0, 1)), 0)
    alpha[interior] = 1
    if opaque_badge:
        enclosed = silhouette.copy()
        ImageDraw.floodfill(enclosed, (0, 0), 128)
        alpha[np.asarray(enclosed) == 0] = 1
    alpha[:2] = alpha[-2:] = 0
    alpha[:, :2] = alpha[:, -2:] = 0
    foreground = np.clip(background + difference / np.maximum(alpha[..., None], .01), 0, 255)
    rgba = Image.fromarray(np.uint8(np.dstack((foreground, alpha * 255))))
    trim = rgba.getbbox()
    if not trim:
        raise ValueError(f"No foreground found in {bounds}")
    solid_trim = rgba.getchannel("A").point(lambda value: 255 if value >= 64 else 0).getbbox()
    near_edge = min(solid_trim[0], solid_trim[1], width - solid_trim[2], height - solid_trim[3]) < 4
    mark = rgba.crop(trim)
    scale = CONTENT / max(mark.size)
    mark = mark.resize(tuple(round(value * scale) for value in mark.size), Image.Resampling.LANCZOS)
    square = Image.new("RGBA", (SIZE, SIZE))
    square.alpha_composite(mark, tuple((SIZE - value) // 2 for value in mark.size))
    return square, [bounds[i % 2] + value for i, value in enumerate(trim)], round(scale, 4), near_edge


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("graphics", type=Path)
    parser.add_argument("lingxi", type=Path)
    parser.add_argument("overview", type=Path)
    parser.add_argument("--project", type=Path, default=Path(__file__).resolve().parents[1])
    args = parser.parse_args()
    out = args.project / "public" / "brand-logos"
    evidence = args.project / "artifacts" / "screenshots" / "brand-logos"
    evidence.mkdir(parents=True, exist_ok=True)
    out.mkdir(parents=True, exist_ok=True)
    source_files = {"graphic": args.graphics, "lingxi": args.lingxi, "primary": args.overview}
    sources = {kind: Image.open(path).convert("RGB") for kind, path in source_files.items()}
    for source in sources.values():
        if source.size != SHEET_SIZE:
            raise ValueError(f"Expected the supplied 1312×1199 sheet, got {source.size}")

    entries = []
    preview = Image.new("RGB", (953, 870), "#ffffff")
    draw = ImageDraw.Draw(preview)
    display_names = ("Coss UI", "Align UI", "daisyUI", "HeroUI")
    for row, kit in enumerate(KITS):
        for family_index, family in enumerate(("lingxi", "graphic")):
            base_y = (row * 2 + family_index) * 108
            draw.text((12, base_y + 22), display_names[row], fill="#1b2729")
            draw.text((12, base_y + 41), family, fill="#485657")
            for index in range(8):
                if family == "lingxi":
                    columns, top, bottom = LINGXI_ROWS[row]
                    center = columns[index]
                    half = 53
                else:
                    center = GRAPHIC_COLUMNS[row][index % 4]
                    top, bottom = GRAPHIC_ROWS[(row // 2) * 2 + index // 4]
                    half = 60
                    if kit == "daisy" and index == 2:
                        bottom += 3
                bounds = (center - half, top, center + half, bottom)
                opaque_badge = kit == "heroui" and family == "graphic" and index in (3, 6)
                square, trim, scale, near_edge = matte_crop(sources[family], bounds, kit == "daisy", opaque_badge)
                filename = f"{kit}-{family}-{index + 1:02}.png"
                square.save(out / filename, optimize=True)
                entries.append({"kit": kit, "family": family, "index": index + 1, "file": filename,
                                "candidate_bbox": bounds, "trim_bbox": trim, "canvas": [SIZE, SIZE],
                                "scale": scale, "label_source": "source grid reading order",
                                "near_candidate_edge": near_edge})
                pos_x = 84 + index * 95
                # Light and dark halves expose matte edges in one review.
                draw.rectangle((pos_x, base_y + 8, pos_x + 82, base_y + 85), fill="#f3f6f5")
                draw.rectangle((pos_x + 42, base_y + 8, pos_x + 82, base_y + 85), fill="#242b29")
                icon = square.resize((72, 72), Image.Resampling.LANCZOS)
                preview.paste(icon, (pos_x + 5, base_y + 10), icon)
                draw.text((pos_x + 36, base_y + 90), f"{index + 1:02}", fill="#485657")
        bounds = PRIMARY_BOXES[row]
        primary, trim, scale, near_edge = matte_crop(sources["primary"], bounds, kit == "daisy", False)
        filename = f"{kit}-primary-01.png"
        primary.save(out / filename, optimize=True)
        entries.append({"kit": kit, "family": "primary", "index": 1, "file": filename,
                        "candidate_bbox": bounds, "trim_bbox": trim, "canvas": [SIZE, SIZE],
                        "scale": scale, "label_source": "overview row heading",
                        "near_candidate_edge": near_edge})
        base_y = row * 216 + 52
        draw.rectangle((844, base_y + 8, 926, base_y + 85), fill="#f3f6f5")
        draw.rectangle((886, base_y + 8, 926, base_y + 85), fill="#242b29")
        icon = primary.resize((72, 72), Image.Resampling.LANCZOS)
        preview.paste(icon, (849, base_y + 10), icon)
        draw.text((863, base_y + 90), "Primary", fill="#485657")
    preview.save(evidence / "asset-contact-sheet.png")
    (out / "manifest.json").write_text(json.dumps({
        "sources": {kind: path.name for kind, path in source_files.items()},
        "source_size": SHEET_SIZE, "processed_at": datetime.now().astimezone().isoformat(timespec="seconds"),
        "segmentation": "measured grid, local background surface and foreground mask",
        "format": "RGBA PNG", "content_max_px": CONTENT, "minimum_padding_px": (SIZE - CONTENT) // 2,
        "assets": entries,
    }, indent=2) + "\n", encoding="utf-8")
    for entry in entries:
        with Image.open(out / entry["file"]) as image:
            image.load()
            assert image.size == (SIZE, SIZE) and image.mode == "RGBA"
            assert image.getchannel("A").getextrema() == (0, 255)
    assert len({entry["file"] for entry in entries}) == len(KITS) * (8 + 8 + 1)
    print(f"Validated {len(entries)} assets in {out}")


if __name__ == "__main__":
    main()
