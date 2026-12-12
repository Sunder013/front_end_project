"""Optional documentation tool: pip install Pillow; python docs/create-demo-gif.py.

Uses actual browser captures produced by frontend/scripts/capture-demo.mjs.
This tool is independent of the application's backend dependencies.
"""
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parent
frames = []
for file in sorted((root / "screenshots").glob("demo-0*.png")):
    with Image.open(file) as image:
        image = image.convert("RGB")
        image.thumbnail((960, 630), Image.Resampling.LANCZOS)
        frames.append(image.convert("P", palette=Image.Palette.ADAPTIVE, colors=128))
if len(frames) != 4:
    raise RuntimeError("Run capture-demo.mjs first: four actual workflow frames are required.")
frames[0].save(root / "demo-flow.gif", save_all=True, append_images=frames[1:],
               duration=[2500, 3500, 2500, 2500], loop=0, optimize=True)
print("Created docs/demo-flow.gif from four actual application captures.")
