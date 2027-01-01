# PDFly Desktop for Windows

PDFly has a Tauri desktop shell around the existing Vite app. It uses the same PDF tools and stores the application UI inside the installer.

## Download and install

1. Open the [latest Windows release](https://github.com/aduseimedia-eng/pdfly/releases/latest) and download the `x64-setup.exe` file.
2. Run the installer and follow the prompts.

The installer is not digitally signed, so Windows SmartScreen may display a warning. Microsoft Edge WebView2 is required; the installer can download it if it is missing, which requires an internet connection. Some features, such as first-time OCR model downloads, also need internet access.

## Build requirements

- Node.js and npm
- Rust stable with the MSVC toolchain
- Visual Studio C++ Build Tools with the Desktop development with C++ workload
- NSIS to create the Windows setup executable

## Run the desktop app

```powershell
npm install
npm run desktop:dev
```

## Create the Windows installer

```powershell
npm install
npm run desktop:build
```

The NSIS setup executable is written under `src-tauri/target/release/bundle/nsis/`.
