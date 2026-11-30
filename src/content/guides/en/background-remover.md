---
title: "Automatic Background Removal Guide"
description: "Remove image backgrounds instantly using local subject segmentation. All processing happens locally in your browser for privacy."
category: "image"
toolId: "background-remover"
---

Removing backgrounds from photos is essential for product photography, profile pictures, and creative design. Lumea runs subject segmentation directly in your browser.

### How It Works

Lumea uses the RMBG-1.4 AI segmentation model via WebAssembly directly inside a browser Web Worker. Calculations run on your local device without sending photos to remote servers.

### How to Use

1. **Upload your image**: Drop a photo (JPG, PNG, WebP) into the tool.
2. **Subject Detection**: The model detects the primary subject and isolates it from the background.
3. **Refine**: Adjust edge smoothing and refinement intensity for clean edges.
4. **Download**: Save your result as a transparent PNG.

### Why Choose Lumea

- **Direct local processing**: Photos never leave your computer. Segmentation calculations execute on local hardware.
- **High quality**: Download transparent PNGs ready for design work.
- **No limits**: Free to use without accounts or processing quotas.
