# Chrome Web Store submission draft

This is a preparation draft for PDFly for Chrome 1.0.3. It has not been submitted or reviewed by Google.

## Package and images

- [Extension ZIP](https://github.com/aduseimedia-eng/pdfly/releases/download/chrome-v1.0.3/PDFly-Chrome-Extension-1.0.3.zip) - upload the ZIP itself to the developer dashboard.
- Store icon: `src-tauri/icons/128x128.png` (also packaged as `icons/128.png` in the ZIP).
- Screenshots: `01-home.png`, `02-reader.png`, and `03-split.png` in this folder. Each is 1280 x 800 and uses a sample document.

## Suggested listing

**Name:** PDFly - PDF tools

**Short description:** Read, organize, and convert PDFs on your device.

**Single purpose:** Help users read and work with PDF documents on their device.

**Description draft:**

Open PDFs in a full browser tab with PDFly. Read and navigate documents, select pages to split, merge files, compress PDFs, add a visible signature, and export to formats such as Word, Excel, PowerPoint, JPG, and PNG. English OCR can add a searchable text layer to scanned pages. Some conversions reconstruct content, so formatting may differ from the original.

The extension has a local document library separate from the PDFly website. PDF processing and the included English OCR model run on the device. Links to external sites and the Windows installer require an internet connection.

## Before submitting

- Google currently requires a developer account, a one-time registration fee, two-step verification, and accurate privacy disclosures. Check the supported publisher locations in the current [registration guidance](https://developer.chrome.com/docs/webstore/register/).
- Provide a public privacy policy and support contact that accurately describe PDFly's data handling. Documents added to the library are stored locally in the extension's IndexedDB; external links leave the extension. Verify the complete data and network behavior before making privacy certifications.
- The manifest declares no extension permissions or host permissions. Chrome's review determines policy compliance; do not claim the package is approved before review.
- Offline tests passed for the toolbar action, PDF viewing, splitting, compression, English OCR, and Word, Excel and PowerPoint exports. The packaged Tesseract dependencies contain CDN fallback URL strings even though PDFly configures local worker, core and model paths in the extension. Review those fallback paths and other bundled dependencies against the [remote-hosted code policy](https://developer.chrome.com/docs/extensions/develop/migrate/remote-hosted-code) before submission.
- Google may request additional information or changes during review. The current ZIP is a manually installed extension and has not been published to the Chrome Web Store.
