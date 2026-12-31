/// <reference types="vite/client" />
import wasmUrl from "@arshad-shah/qpdf-wasm/qpdf.wasm?url";
import { configure, decrypt, encrypt, optimize } from "@arshad-shah/qpdf-wasm";

type Request = {
  id: number;
  operation: "compress" | "protect" | "unlock";
  bytes: ArrayBuffer;
  userPassword?: string;
  ownerPassword?: string;
  quality?: "small" | "balanced" | "high";
};

type WorkerScope = {
  onmessage: ((event: MessageEvent<Request>) => void) | null;
  postMessage: (value: unknown, transfer?: Transferable[]) => void;
};
const scope = self as unknown as WorkerScope;
configure({ wasmUrl });

scope.onmessage = async ({ data }) => {
  try {
    const input = new Uint8Array(data.bytes);
    const result = data.operation === "protect"
      ? await encrypt(input, {
          userPassword: data.userPassword ?? "",
          ownerPassword: data.ownerPassword ?? "",
          permissions: { print: "full", modify: "none", extract: false },
        })
      : data.operation === "unlock"
        ? await decrypt(input, data.userPassword ?? "")
        : await optimize(input, {
            objectStreams: "generate",
            compressStreams: true,
            recompressFlate: true,
            removeUnreferenced: true,
          });
    scope.postMessage(
      { id: data.id, bytes: result.bytes.buffer, warnings: result.warnings },
      [result.bytes.buffer as ArrayBuffer],
    );
  } catch (error) {
    scope.postMessage({
      id: data.id,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
