# PDFly Desktop for Windows

PDFly now has a Tauri desktop shell around the existing Vite app. It uses the same PDF tools and stores the application UI inside the installer.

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
