"""python3 scripts/sheet.py out.png height img img ... : lay screenshots side by side."""
import sys
from PIL import Image
out, h = sys.argv[1], int(sys.argv[2])
ims = [Image.open(p).convert("RGB") for p in sys.argv[3:]]
ims = [i.resize((round(i.width * h / i.height), h), Image.LANCZOS) for i in ims]
sheet = Image.new("RGB", (sum(i.width for i in ims) + 10 * (len(ims) - 1), h), "#ff00ff")
x = 0
for i in ims:
    sheet.paste(i, (x, 0)); x += i.width + 10
sheet.save(out)
