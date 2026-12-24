"use client";

import { useRef, useState } from "react";
import SignatureCanvas from "react-signature-canvas";

export interface SignaturePadProps {
  initialSignatureUrl?: string | null;
  onSave: (dataUrl: string) => void | Promise<void>;
  saving?: boolean;
}

// Phones draw at up to three times the visible size. Nothing displays a
// signature that large, so save a smaller copy to keep the database small.
const SAVED_WIDTH = 500;

function toSmallPng(source: HTMLCanvasElement): string {
  const scale = Math.min(1, SAVED_WIDTH / source.width);
  const copy = document.createElement("canvas");
  copy.width = Math.round(source.width * scale);
  copy.height = Math.round(source.height * scale);
  const context = copy.getContext("2d");
  if (!context) return source.toDataURL("image/png");
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, copy.width, copy.height);
  return copy.toDataURL("image/png");
}

/**
 * Wraps `react-signature-canvas`. If `initialSignatureUrl` is provided,
 * shows that existing signature image with a "Redraw" button that reveals
 * the drawable canvas; otherwise shows the canvas directly. On "Save
 * Signature", exports the trimmed canvas as a PNG data URL and calls
 * `onSave`.
 */
export function SignaturePad({
  initialSignatureUrl,
  onSave,
  saving = false,
}: SignaturePadProps) {
  const sigCanvasRef = useRef<SignatureCanvas>(null);
  const [isDrawing, setIsDrawing] = useState(!initialSignatureUrl);
  const [isEmpty, setIsEmpty] = useState(true);

  function handleClear() {
    sigCanvasRef.current?.clear();
    setIsEmpty(true);
  }

  async function handleSave() {
    const canvas = sigCanvasRef.current;
    if (!canvas || canvas.isEmpty()) return;

    // Not using getTrimmedCanvas() here: it depends on the separate
    // `trim-canvas` package, whose CJS/ESM interop breaks under this
    // project's webpack build (throws "v is not a function" at runtime in
    // production). Every place a signature is displayed already sizes it
    // with object-contain, so the untrimmed whitespace margin is harmless.
    await onSave(toSmallPng(canvas.getCanvas()));
  }

  if (!isDrawing && initialSignatureUrl) {
    return (
      <div className="flex flex-col gap-3">
        <div className="rounded-lg border border-surface-border bg-white p-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- base64 data URL, not a remote image next/image can optimize */}
          <img
            src={initialSignatureUrl}
            alt="Your saved signature"
            className="h-[120px] w-full object-contain"
          />
        </div>
        <button
          type="button"
          onClick={() => setIsDrawing(true)}
          className="self-start rounded-md border border-surface-border bg-surface px-4 py-2 text-sm font-medium text-text-primary hover:bg-surface-card"
        >
          Redraw
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="w-full overflow-hidden rounded-lg border border-surface-border bg-white">
        <SignatureCanvas
          ref={sigCanvasRef}
          penColor="#1a2733"
          canvasProps={{
            className: "w-full h-[200px] touch-none",
          }}
          onBegin={() => setIsEmpty(false)}
        />
      </div>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={handleClear}
          disabled={saving}
          className="rounded-md border border-surface-border bg-surface px-4 py-2 text-sm font-medium text-text-primary hover:bg-surface-card disabled:opacity-50"
        >
          Clear
        </button>
        {initialSignatureUrl && (
          <button
            type="button"
            onClick={() => setIsDrawing(false)}
            disabled={saving}
            className="rounded-md border border-surface-border bg-surface px-4 py-2 text-sm font-medium text-text-primary hover:bg-surface-card disabled:opacity-50"
          >
            Cancel
          </button>
        )}
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || isEmpty}
          className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save Signature"}
        </button>
      </div>
    </div>
  );
}

export default SignaturePad;
