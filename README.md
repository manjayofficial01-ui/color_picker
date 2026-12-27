<div align="center">

<img src="icons/icon128.png" width="80" alt="ColorWheel logo">

# ColorWheel

**A modern color toolkit for Chrome — pick, harmonize, and export colors with perceptual precision.**

![Version](https://img.shields.io/badge/version-3.1.0-7c3aed) ![License](https://img.shields.io/badge/license-MITNC--1.0-06b6d4) ![Chrome](https://img.shields.io/badge/Chrome-116%2B-4285F4) ![Manifest](https://img.shields.io/badge/Manifest-V3-34A853)

</div>

---

ColorWheel is a precision color picker built on a **retina color wheel** with touch and full keyboard support. Pick colors from the wheel, the screen-wide **eyedropper**, or a **full-page color analyzer**. Build palettes from **10 harmony modes**, check **WCAG contrast**, preview **color blindness**, and copy every modern format — **HEX, RGB, HSL, OKLCH, Display P3, CMYK** — with exports for **CSS, SCSS, Tailwind, and JSON**.

It runs three ways: as a **popup**, docked in Chrome's **side panel**, or as an always-on-top **floating window**.

## ✨ Features

| Category | What you get |
|---|---|
| 🎨 **Color picking** | Retina color wheel (canvas), H/S/L sliders, native color input, HEX entry, Space-bar randomizer |
| 💧 **Eyedropper** | Pick any pixel on screen with the native EyeDropper API |
| 🔍 **Page analyzer** | Extract the color palette of any webpage |
| 🌈 **Harmony modes** | Analogous, Monochromatic, Triad, Complementary, Split-Complementary, Square, Tetradic, Compound, Shades, plus a custom-angle generator — drawn live on the wheel |
| 📋 **Formats** | HEX, RGB, HSL, OKLCH, `color(display-p3 …)`, CMYK, and the nearest CSS named color (perceptual OKLab matching) — click any chip to copy |
| ♿ **Accessibility** | WCAG contrast ratios with AAA/AA badges against white & black, and Protanopia / Deuteranopia / Tritanopia simulation |
| 🖼 **Palette views** | Palette swatches, tints & shades scale, 30-color history, and saved palettes |
| 📤 **Exports** | CSS Variables, CSS Color 4 + Display P3, SCSS, Tailwind config, and JSON |
| 🪟 **Three surfaces** | Toolbar popup, Chrome side panel, and a floating always-available window — views stay in sync |
| ⌨️ **Keyboard first** | `Alt+Shift+C` opens ColorWheel; the wheel is fully operable without a mouse |

## 📸 Screenshots

**Popup — color wheel, harmony, and every format at a glance**

![ColorWheel popup with color wheel, format chips and harmony modes](docs/screenshots/popup.png)

**Palette tab — WCAG contrast badges, vision simulation, save & export**

![Palette tab with AAA/AA contrast badges and export actions](docs/screenshots/palette.png)

**Side panel — docked next to any page**

![ColorWheel in the Chrome side panel](docs/screenshots/sidepanel.png)

**Floating window — always available while you work**

![ColorWheel floating window](docs/screenshots/float-window.png)

## 🚀 Installation

### Step 1 — Download the extension

Clone this repository (or download it as a ZIP and extract it):

```bash
git clone https://github.com/manjayofficial01-ui/color_picker.git
```

> 💡 If you downloaded a ZIP, extract it to a folder you'll keep around — Chrome loads the extension directly from this folder.

### Step 2 — Open the Chrome Extensions page

Open Chrome and navigate to:

```
chrome://extensions
```

(Or click the **⋮** menu → **Extensions** → **Manage Extensions**.)

### Step 3 — Enable Developer mode

Toggle **Developer mode** ON in the top-right corner of the Extensions page.

### Step 4 — Load the extension

Click **Load unpacked** (top-left), then select the cloned `color_picker` folder — the one containing `manifest.json`.

### Step 5 — Pin it to the toolbar

Click the puzzle-piece 🧩 icon in Chrome's toolbar and pin **ColorWheel** for one-click access.

### Step 6 — Start picking colors! 🎉

Click the ColorWheel icon, or press **`Alt+Shift+C`** anywhere in Chrome.

> ✅ Requires **Chrome 116 or newer** (also works in Edge, Brave, and other Chromium browsers — load it the same way via their extensions page).

## 📖 Usage

- **Pick a color** — drag on the color wheel, adjust the H/S/L sliders, type a HEX value, or click the eyedropper button to grab any pixel on screen.
- **Copy a format** — click any format chip (HEX, RGB, HSL, OKLCH, P3, CMYK, NAME) to copy it, or use **Copy All**.
- **Build a palette** — choose one of the 10 harmony modes; the relationships are drawn on the wheel. Press **Save** to keep a palette, **Export** for CSS/SCSS/Tailwind/JSON.
- **Check accessibility** — every swatch shows its WCAG AAA/AA contrast badge; switch the vision dropdown to simulate Protanopia, Deuteranopia, or Tritanopia.
- **Analyze a page** — click the magnifier 🔍 in the header to extract the colors used on the current site.
- **Switch surfaces** — use the header buttons to move between the popup, the side panel, and the floating window. Your color, history, and palettes follow you.

### Keyboard shortcuts

| Shortcut | Action |
|---|---|
| `Alt+Shift+C` | Open ColorWheel |
| `Space` | Random color |
| `Tab` / arrow keys | Operate the wheel without a mouse |

## 🗂 Project Structure

```
color_picker/
├── manifest.json        # Manifest V3 configuration
├── popup.html           # Toolbar popup UI
├── sidepanel.html       # Chrome side panel UI
├── panel.html           # Floating window UI
├── app.js               # Shared application logic (wheel, harmony, exports)
├── color-core.js        # Color science: OKLab/OKLCH, Display P3, CSS names
├── background.js        # Service worker: side panel & floating window
├── style.css            # Styling
├── icons/               # Toolbar & store icons
└── docs/screenshots/    # README screenshots
```

## 🔒 Privacy

ColorWheel works entirely on your device. It has **no servers, no analytics, and no tracking**. History and saved palettes are stored locally via `chrome.storage.local`. The page analyzer and eyedropper run only when you invoke them, on the tab you're viewing.

## 🤝 Contributing

Contributions are welcome! Feel free to open an issue or submit a pull request.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the [MITNC-1.0 License](LICENSE).

---

<div align="center">

**Author:** [Manjay Dongol](https://github.com/manjayofficial01-ui) · Made with 🎨 for designers and developers

</div>
