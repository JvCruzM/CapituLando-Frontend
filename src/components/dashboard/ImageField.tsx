"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Minus, Plus, RotateCcw } from "lucide-react";
import {
  cropDimensions,
  drawImageCrop,
  encodeImageCrop,
} from "@/lib/image-crop";
import { WorldDialog } from "./WorldDialog";

const formats = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
  "image/svg+xml",
];
const geometries = { square: 1, portrait: 2 / 3, landscape: 16 / 9 };
type Frame = keyof typeof geometries | "original";
const centered = { x: 50, y: 50 };
const clamp = (position: number) => Math.max(0, Math.min(100, position));

const inputClass =
  "mt-1 w-full rounded-xl border border-stone-300 bg-white p-2.5 text-stone-900 dark:border-[#382b47] dark:bg-[#221a2b] dark:text-stone-100";

export function ImageField({
  label = "URL da imagem",
  value,
  onChange,
  frame = "original",
}: {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  frame?: Frame;
}) {
  const id = useId();
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const attached = value.startsWith("data:image/");

  return (
    <div className="space-y-2 text-xs">
      <label className="block font-bold" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        type="url"
        maxLength={4096}
        className={inputClass}
        value={attached ? "" : value}
        placeholder={attached ? "Imagem anexada pelo arquivo" : "https://..."}
        onChange={(event) => onChange(event.target.value)}
      />
      <label htmlFor={id + "-file"} className="block font-bold">
        Arquivo de imagem
      </label>
      <input
        id={id + "-file"}
        type="file"
        accept={formats.join(",")}
        className="block w-full file:mr-2 file:rounded-lg file:border-0 file:bg-[#4b1d3f] file:px-3 file:py-2 file:font-bold file:text-white"
        onChange={(event) => {
          const selected = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (!selected) return;
          setError("");
          if (!formats.includes(selected.type)) {
            setError("Escolha uma imagem JPG, PNG, WebP, AVIF, GIF ou SVG.");
          } else if (selected.size > 25 * 1024 * 1024) {
            setError(
              "O arquivo deve ter até 25 MB. Reduza a imagem ou use um link.",
            );
          } else {
            setFile(selected);
          }
        }}
      />
      {error && (
        <p role="alert" className="text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      {value && (
        <div className="flex items-center gap-3">
          {attached && (
            <Image
              src={value}
              alt="Prévia da imagem anexada"
              width={64}
              height={64}
              unoptimized
              className="h-16 w-16 rounded-lg object-contain"
            />
          )}
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => onChange("")}
          >
            Remover imagem
          </button>
        </div>
      )}
      {file &&
        createPortal(
          <CropDialog
            file={file}
            frame={frame}
            onClose={() => setFile(null)}
            onApply={(dataUrl) => {
              onChange(dataUrl);
              setFile(null);
            }}
          />,
          document.body,
        )}
    </div>
  );
}

function CropDialog({
  file,
  frame,
  onClose,
  onApply,
}: {
  file: File;
  frame: Frame;
  onClose: () => void;
  onApply: (dataUrl: string) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const hintId = useId();
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [ratio, setRatio] = useState(frame);
  const [zoom, setZoom] = useState(1);
  const [position, setPosition] = useState(centered);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const decoded = new window.Image();
    let active = true;
    decoded.src = url;
    void decoded
      .decode()
      .then(() => {
        if (!active) return;
        if (
          !decoded.naturalWidth ||
          !decoded.naturalHeight ||
          decoded.naturalWidth * decoded.naturalHeight > 48_000_000
        ) {
          setError("A resolução é muito alta. Reduza a imagem ou use um link.");
          return;
        }
        setImage(decoded);
      })
      .catch(() => {
        if (active)
          setError("Não foi possível abrir a imagem. Escolha outro arquivo.");
      });
    return () => {
      active = false;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  const aspect =
    ratio === "original"
      ? image
        ? image.naturalWidth / image.naturalHeight
        : 1
      : geometries[ratio];

  useEffect(() => {
    if (image && canvas.current)
      drawImageCrop(
        canvas.current,
        image,
        aspect,
        zoom,
        position.x,
        position.y,
        480,
      );
  }, [image, aspect, zoom, position]);

  function pan(dx: number, dy: number, bounds: DOMRect) {
    if (!image || !bounds.width || !bounds.height) return;
    const crop = cropDimensions(image, aspect, zoom);
    const overflowX = image.naturalWidth - crop.width;
    const overflowY = image.naturalHeight - crop.height;
    const x =
      overflowX > 0 ? (100 * dx * crop.width) / (bounds.width * overflowX) : 0;
    const y =
      overflowY > 0
        ? (100 * dy * crop.height) / (bounds.height * overflowY)
        : 0;
    setPosition((current) => ({
      x: clamp(current.x - x),
      y: clamp(current.y - y),
    }));
  }

  async function apply() {
    if (!image || busy) return;
    setBusy(true);
    setError("");
    try {
      onApply(
        await encodeImageCrop(image, aspect, zoom, position.x, position.y),
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível usar a imagem.",
      );
      setBusy(false);
    }
  }

  return (
    <WorldDialog title="Recortar imagem" onClose={onClose} busy={busy}>
      <div className="space-y-3 text-sm">
        {image ? (
          <>
            <p id={hintId} className="text-stone-600 dark:text-stone-300">
              Arraste a foto ou use as setas do teclado para ajustar o
              enquadramento.
            </p>
            <div className="rounded-2xl bg-stone-100 p-3 dark:bg-[#120e17]">
              <div
                className="relative mx-auto"
                style={{ width: `min(100%, ${Math.min(480, 300 * aspect)}px)` }}
              >
                <canvas
                  ref={canvas}
                  role="img"
                  aria-label="Prévia do recorte"
                  aria-describedby={hintId}
                  tabIndex={busy ? -1 : 0}
                  className="block w-full touch-none rounded-md bg-stone-200 outline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-600 dark:bg-stone-800 cursor-grab active:cursor-grabbing"
                  onPointerDown={(event) => {
                    if (busy || !event.isPrimary || event.button !== 0) return;
                    drag.current = {
                      id: event.pointerId,
                      x: event.clientX,
                      y: event.clientY,
                    };
                    event.currentTarget.setPointerCapture(event.pointerId);
                  }}
                  onPointerMove={(event) => {
                    const pointer = drag.current;
                    if (busy || !pointer || pointer.id !== event.pointerId)
                      return;
                    pan(
                      event.clientX - pointer.x,
                      event.clientY - pointer.y,
                      event.currentTarget.getBoundingClientRect(),
                    );
                    pointer.x = event.clientX;
                    pointer.y = event.clientY;
                  }}
                  onLostPointerCapture={() => {
                    drag.current = null;
                  }}
                  onKeyDown={(event) => {
                    const direction = {
                      ArrowUp: [0, -8],
                      ArrowDown: [0, 8],
                      ArrowLeft: [-8, 0],
                      ArrowRight: [8, 0],
                    }[event.key];
                    if (!direction || busy) return;
                    event.preventDefault();
                    pan(
                      direction[0],
                      direction[1],
                      event.currentTarget.getBoundingClientRect(),
                    );
                  }}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 overflow-hidden rounded-md border border-white/70"
                >
                  {Array.from({ length: 9 }, (_, index) => (
                    <span key={index} className="border border-white/25" />
                  ))}
                </div>
              </div>
            </div>
          </>
        ) : (
          !error && <p role="status">Abrindo imagem…</p>
        )}
        {error && (
          <p role="alert" className="text-red-700 dark:text-red-300">
            {error}
          </p>
        )}
        <fieldset
          disabled={!image || busy}
          className="flex flex-wrap items-end justify-between gap-3"
        >
          <label className="grid gap-1 text-xs font-semibold">
            Proporção
            <select
              value={ratio}
              onChange={(event) => setRatio(event.target.value as Frame)}
              className="min-h-9 rounded-lg border bg-white px-2 dark:bg-[#221a2b]"
            >
              <option value="original">Original</option>
              <option value="square">Quadrada</option>
              <option value="portrait">Retrato</option>
              <option value="landscape">Paisagem</option>
            </select>
          </label>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Diminuir zoom"
              disabled={zoom <= 1}
              onClick={() => setZoom((value) => Math.max(1, value - 0.25))}
              className="grid h-9 w-9 place-items-center rounded-lg border disabled:opacity-40"
            >
              <Minus size={16} />
            </button>
            <output
              aria-label="Ampliação"
              className="min-w-12 text-center text-xs tabular-nums"
            >
              {Math.round(zoom * 100)}%
            </output>
            <button
              type="button"
              aria-label="Aumentar zoom"
              disabled={zoom >= 4}
              onClick={() => setZoom((value) => Math.min(4, value + 0.25))}
              className="grid h-9 w-9 place-items-center rounded-lg border disabled:opacity-40"
            >
              <Plus size={16} />
            </button>
            <button
              type="button"
              aria-label="Redefinir recorte"
              onClick={() => {
                setRatio(frame);
                setZoom(1);
                setPosition(centered);
              }}
              className="grid h-9 w-9 place-items-center rounded-lg border"
            >
              <RotateCcw size={15} />
            </button>
          </div>
        </fieldset>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-xl px-4 py-2"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!image || busy}
            onClick={() => void apply()}
            className="rounded-xl bg-[#4b1d3f] px-4 py-2 font-bold text-white disabled:opacity-50"
          >
            {busy ? "Compactando…" : "Usar imagem"}
          </button>
        </div>
      </div>
    </WorldDialog>
  );
}
