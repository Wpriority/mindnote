from PIL import Image, ImageDraw

SIZE = 1024
OUT_PNG = r"C:\Users\26046\Desktop\prepareForJob\mindnote\build\icon.png"
OUT_ICO = r"C:\Users\26046\Desktop\prepareForJob\mindnote\build\icon.ico"

im = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
d = ImageDraw.Draw(im)

# 圆角底
d.rounded_rectangle([36, 36, 988, 988], radius=210, fill="#c96442")

# 白色 M
m = [
    (250, 730),
    (250, 300),
    (512, 560),
    (774, 300),
    (774, 730),
    (648, 730),
    (648, 470),
    (512, 610),
    (376, 470),
    (376, 730),
]
d.polygon(m, fill="#ffffff")

# 右上角小菱形，呼应 ◈
d.polygon([(790, 210), (836, 256), (790, 302), (744, 256)], fill="#f6d7c9")

im.save(OUT_PNG)
im.save(OUT_ICO, sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
print("saved", OUT_PNG, OUT_ICO)
