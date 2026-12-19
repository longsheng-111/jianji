"""生成简记的应用图标（ICO + PNG）。

先以 1024px 超采样绘制，再缩小到各尺寸，保证 16/32/48px 下依旧清晰。
用法：python scripts/make_icon.py
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets"
ASSETS.mkdir(exist_ok=True)
S = 1024


def lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def make():
    # 背景渐变
    top = (53, 136, 103)
    bottom = (34, 89, 69)
    grad = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grad)
    for y in range(S):
        t = y / (S - 1)
        color = lerp(top, bottom, t) + (255,)
        gd.line([(0, y), (S, y)], fill=color)
    # 对角方向再提亮左上区域
    glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    gl = ImageDraw.Draw(glow)
    gl.ellipse((-260, -360, 650, 550), fill=(111, 192, 153, 80))
    glow = glow.filter(ImageFilter.GaussianBlur(90))
    grad = Image.alpha_composite(grad, glow)

    # 圆角方形蒙版
    mask = Image.new("L", (S, S), 0)
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle((28, 28, S - 28, S - 28), radius=270, fill=255)
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    img.paste(grad, (0, 0), mask)
    d = ImageDraw.Draw(img)

    # 书页下方柔和阴影
    shadow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle((212, 314, 836, 802), radius=90, fill=(8, 38, 26, 120))
    shadow = shadow.filter(ImageFilter.GaussianBlur(30))
    shadow.putalpha(Image.composite(shadow.getchannel("A"), Image.new("L", (S, S), 0), mask))
    img = Image.alpha_composite(img, shadow)
    d = ImageDraw.Draw(img)

    # 左页、右页：打开的一本小账簿
    d.rounded_rectangle((232, 278, 490, 742), radius=76, fill=(251, 253, 249, 255))
    d.rounded_rectangle((526, 278, 790, 742), radius=76, fill=(220, 238, 228, 255))
    # 书脊阴影
    d.rounded_rectangle((482, 304, 536, 716), radius=20, fill=(31, 92, 69, 90))
    # 页面文字线条（极简）
    line_color = (64, 133, 105, 255)
    for y, x2 in ((382, 444), (462, 424)):
        d.line([(298, y), (x2, y)], fill=line_color, width=30)
        d.line([(298, y), (x2, y)], fill=line_color, width=30)
    for y, x2 in ((382, 728), (462, 710)):
        d.line([(580, y), (x2, y)], fill=line_color, width=30)
    # 圆头端点
    for y, x1, x2 in ((382, 298, 444), (462, 298, 424), (382, 580, 728), (462, 580, 710)):
        d.ellipse((x1 - 15, y - 15, x1 + 15, y + 15), fill=line_color)
        d.ellipse((x2 - 15, y - 15, x2 + 15, y + 15), fill=line_color)
        if y == 382 or y == 462:
            pass
    # 书签阅读线（右下小色块）
    d.rounded_rectangle((580, 542, 634, 636), radius=22, fill=(78, 158, 124, 255))
    d.rounded_rectangle((666, 542, 720, 590), radius=22, fill=(165, 206, 181, 255))

    # 顶部右侧的小嫩叶，呼应「认真生活」
    leaf = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ld = ImageDraw.Draw(leaf)
    ld.ellipse((662, 176, 842, 318), fill=(242, 205, 121, 255))
    leaf = leaf.rotate(-26, resample=Image.BICUBIC, center=(760, 250))
    img = Image.alpha_composite(img, leaf)
    # 叶脉
    d = ImageDraw.Draw(img)
    d.line([(686, 278), (798, 222)], fill=(206, 161, 74, 180), width=14)

    # 轻微高光边缘
    edge = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ed = ImageDraw.Draw(edge)
    ed.rounded_rectangle((39, 39, S - 39, S - 39), radius=260, outline=(255, 255, 255, 34), width=13)
    img = Image.alpha_composite(img, edge)

    img512 = img.resize((512, 512), Image.LANCZOS)
    img512.save(ASSETS / "icon.png")

    # 多尺寸 ICO
    sizes = [16, 24, 32, 48, 64, 128, 256]
    frames = [img.resize((s, s), Image.LANCZOS) for s in sizes]
    frames[-1].save(ASSETS / "icon.ico", format="ICO", sizes=[(s, s) for s in sizes], append_images=frames[:-1])
    print("已生成:", ASSETS / "icon.png", ASSETS / "icon.ico")


if __name__ == "__main__":
    make()
