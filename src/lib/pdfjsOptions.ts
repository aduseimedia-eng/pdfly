const assetBase = `${import.meta.env.BASE_URL}pdfjs/`;

export const pdfjsAssetOptions = {
  cMapUrl: `${assetBase}cmaps/`,
  cMapPacked: true,
  standardFontDataUrl: `${assetBase}standard_fonts/`,
  wasmUrl: `${assetBase}wasm/`,
};
