export type PdfSignaturePosition = { x: number; y: number; width: number; height: number; rotation: number };

/** Convert the chosen visual center to the PDF drawing origin for a rotated page. */
export function signatureOrigin(position: PdfSignaturePosition): { x: number; y: number } {
  if (![position.x, position.y, position.width, position.height, position.rotation].every(Number.isFinite) || position.width <= 0 || position.height <= 0) {
    throw new Error("Choose a valid signature position.");
  }
  const angle = position.rotation * Math.PI / 180;
  return {
    x: position.x - (Math.cos(angle) * position.width - Math.sin(angle) * position.height) / 2,
    y: position.y - (Math.sin(angle) * position.width + Math.cos(angle) * position.height) / 2,
  };
}
