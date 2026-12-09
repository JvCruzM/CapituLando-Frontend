"use client";

import Image from "next/image";
import { useState } from "react";

export function WorldRecordImage({
  src,
  alt,
  detail = false,
}: {
  src: string;
  alt: string;
  detail?: boolean;
}) {
  const [failedSrc, setFailedSrc] = useState<string>();

  return (
    <div
      className={`relative grid w-full place-items-center overflow-hidden bg-stone-100 dark:bg-[#221a2b] ${detail ? "h-[clamp(12rem,45vh,22rem)]" : "aspect-[4/3] max-h-56"}`}
    >
      {failedSrc === src ? (
        <p className="px-4 text-center text-sm text-stone-600 dark:text-stone-300">
          Imagem indisponível
        </p>
      ) : (
        <Image
          src={src}
          alt={alt}
          fill
          sizes={
            detail
              ? "(max-width: 640px) 100vw, 640px"
              : "(max-width: 640px) 100vw, 400px"
          }
          unoptimized
          className="object-contain p-2"
          onError={() => setFailedSrc(src)}
        />
      )}
    </div>
  );
}
