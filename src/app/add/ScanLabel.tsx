"use client";

import { useRef, useState } from "react";
import { hasAnything, parseLabel, type LabelFacts } from "./label";
import type { Estimate } from "./claude";

const QTYS = [0.5, 1, 1.5, 2, 3];

/**
 * Prepare the photo for recognition: bring the long side to about 2000px (shrinking big phone photos
 * for speed, enlarging small ones so the fine print is tall enough to read), then grey-scale it and
 * stretch the contrast so print stands out from the packaging.
 */
async function toCanvas(file: File): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(3, 2000 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();

  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = img.data;
  const hist = new Uint32Array(256);
  for (let i = 0; i < px.length; i += 4) {
    const g = (px[i] * 77 + px[i + 1] * 150 + px[i + 2] * 29) >> 8;
    px[i] = g;
    hist[g]++;
  }
  // Stretch between the 2nd and 98th percentile of brightness.
  const total = px.length / 4;
  let lo = 0, hi = 255, acc = 0;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= total * 0.02) { lo = v; break; } }
  acc = 0;
  for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc >= total * 0.02) { hi = v; break; } }
  const span = Math.max(1, hi - lo);
  for (let i = 0; i < px.length; i += 4) {
    const g = Math.max(0, Math.min(255, ((px[i] - lo) * 255) / span));
    px[i] = px[i + 1] = px[i + 2] = g;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * Photo of a Nutrition Facts label → numbers. The text recognition runs in this browser
 * (Tesseract compiled to WebAssembly), so the photo never leaves the phone and no API key is involved.
 */
export function ScanLabel({ onEstimate }: { onEstimate: (e: Estimate) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<"idle" | "reading" | "done" | "failed">("idle");
  const [progress, setProgress] = useState(0);
  const [facts, setFacts] = useState<LabelFacts | null>(null);
  const [qty, setQty] = useState(1);
  const [error, setError] = useState("");

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-picking the same photo
    if (!file) return;
    setStatus("reading"); setProgress(0); setFacts(null); setError(""); setQty(1);
    try {
      const canvas = await toCanvas(file);
      const { createWorker } = await import("tesseract.js");
      const worker = await createWorker("eng", 1, {
        logger: (m: { status: string; progress: number }) => { if (m.status === "recognizing text") setProgress(m.progress); },
      });
      const { data } = await worker.recognize(canvas);
      await worker.terminate();
      const parsed = parseLabel(data.text);
      if (!hasAnything(parsed)) {
        setStatus("failed");
        setError("Couldn't read numbers from that photo. Try again closer, straight on, in good light.");
        return;
      }
      setFacts(parsed);
      setStatus("done");
    } catch {
      setStatus("failed");
      setError("The label reader couldn't load. It needs an internet connection the first time.");
    }
  }

  const scaled = (v?: number) => (v === undefined ? undefined : Math.round(v * qty * 10) / 10);
  const cell = (label: string, v: number | undefined, color = "") => (
    <div>
      <b className={`block text-lg ${color}`}>{v === undefined ? "?" : scaled(v)}{v !== undefined && label !== "cal" ? "g" : ""}</b>
      <span className="text-xs text-muted">{label}</span>
    </div>
  );

  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <input ref={input} type="file" accept="image/*" capture="environment" onChange={onFile} className="hidden" aria-label="Nutrition label photo" />
      <button type="button" onClick={() => input.current?.click()} disabled={status === "reading"}
        className="w-full rounded-xl bg-surface-2 py-3 text-sm font-semibold text-lime disabled:text-muted">
        {status === "reading" ? `Reading label… ${Math.round(progress * 100)}%` : status === "done" ? "📷 Scan a different label" : "📷 Scan a nutrition label"}
      </button>
      {status === "reading" && (
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-surface-2"><div className="h-full bg-lime" style={{ width: `${progress * 100}%`, transition: "width 200ms" }} /></div>
      )}
      {status === "idle" && <p className="mt-2 text-xs text-muted">Take a photo of the Nutrition Facts panel. It’s read on your phone, then you check the numbers.</p>}
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}

      {facts && status === "done" && (
        <div className="mt-3 space-y-3">
          <p className="text-xs text-muted">Per serving{facts.serving ? ` (${facts.serving})` : ""}. How many servings did you eat?</p>
          <div className="flex items-center gap-2">
            {QTYS.map((n) => (
              <button key={n} type="button" onClick={() => setQty(n)}
                className={`rounded-lg px-2.5 py-1.5 text-sm tabular-nums ${qty === n ? "bg-lime font-bold text-bg" : "bg-surface-2 text-muted"}`}>{n}</button>
            ))}
            <input type="number" inputMode="decimal" step="any" min="0.1" max="20" value={qty} aria-label="Custom servings"
              onChange={(e) => setQty(Math.min(20, Math.max(0, Number(e.target.value) || 0)))}
              className="w-14 rounded-lg border border-line bg-surface-2 px-2 py-1.5 text-center text-sm tabular-nums" />
          </div>
          <div className="grid grid-cols-4 gap-2 text-center text-sm tabular-nums">
            {cell("cal", facts.calories)}
            {cell("protein", facts.protein, "text-protein")}
            {cell("carbs", facts.carbs, "text-carbs")}
            {cell("fat", facts.fat, "text-fat")}
          </div>
          {[facts.calories, facts.protein, facts.carbs, facts.fat].includes(undefined) && (
            <p className="text-xs text-fat">A “?” means that line wasn’t readable. You can type it in on the next step.</p>
          )}
          <button type="button" disabled={!(qty > 0)} className="btn-primary w-full"
            onClick={() => onEstimate({ from: "label", calories: scaled(facts.calories), protein: scaled(facts.protein), carbs: scaled(facts.carbs), fat: scaled(facts.fat) })}>
            Use these numbers
          </button>
        </div>
      )}
    </div>
  );
}
