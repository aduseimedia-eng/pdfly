# PDFly for Chrome

PDFly can run as a locally installed Chrome extension. Clicking its toolbar icon opens the full app in a new tab. The extension packages the app and its English OCR model, and its local document library is separate from the PDFly website.

## Install

1. Download [PDFly for Chrome](https://github.com/aduseimedia-eng/pdfly/releases/download/chrome-v1.0.3/PDFly-Chrome-Extension-1.0.3.zip).
2. Extract the ZIP to a folder you will keep on your computer.
3. Open `chrome://extensions` in Chrome and enable **Developer mode**.
4. Select **Load unpacked**, then choose the extracted folder containing `manifest.json`.
5. Open Chrome's Extensions menu and pin PDFly. Select its toolbar icon to open the app.

This is a locally installed extension, not a Chrome Web Store listing. It does not update automatically; download and load a newer version manually when available. Links to external websites and the Windows installer require internet access.

## Build

With Node.js installed, run `npm ci` followed by `npm run build:extension`. The unpacked extension is written to `dist-extension/` and the distributable ZIP to `artifacts/`. Chrome extension executable code and the English OCR model are packaged locally.
