# PDFly

[Open PDFly](https://aduseimedia-eng.github.io/pdfly/) to read and work with PDFs in your browser.

[Download PDFly for Windows](https://github.com/aduseimedia-eng/pdfly/releases/latest) and install it on your desktop.

[Download PDFly for Chrome](https://github.com/aduseimedia-eng/pdfly/releases/download/chrome-v1.0.3/PDFly-Chrome-Extension-1.0.3.zip) and follow the [installation instructions](CHROME_EXTENSION.md).

The repository contains the app's source code. The live site is published from the `pdfly-pages` branch. To build and publish the current checkout, run `npm run publish:pages` with GitHub push access. The command does not force-push.

To run it locally, install Node.js and run:

```sh
npm ci
npm run dev
```

For the Windows desktop build, see [DESKTOP.md](DESKTOP.md).
