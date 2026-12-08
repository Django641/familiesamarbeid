"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Share } from "lucide-react";

import { buttonClass } from "@/components/ui/button";

type Props = { id: string; name: string; contentType: string };

/**
 * Viser et dokument inne i appen. PDF tegnes med pdf.js til bilder (iPhone viser bare
 * første side av en PDF i en iframe), bilder vises direkte, andre typer kan deles/lastes ned.
 * Del-knappen gir iPhone-ens delingsark (Lagre i Filer, Skriv ut, Åpne i …).
 */
export function DocumentViewer({ id, name, contentType }: Props) {
  const src = `/api/filer/${id}`;
  const type = contentType.split(";")[0].trim().toLowerCase();
  const isPdf = type === "application/pdf" || (!type && name.toLowerCase().endsWith(".pdf"));
  const isImage = type.startsWith("image/");

  return (
    <div className="flex flex-col gap-3">
      {isPdf ? (
        <PdfPages src={src} name={name} />
      ) : isImage ? (
        // eslint-disable-next-line @next/next/no-img-element -- privat fil via autentisert rute, ikke optimaliserbar
        <img src={src} alt={name} className="w-full rounded-xl bg-white" />
      ) : (
        <p className="rounded-2xl bg-[var(--color-surface)] px-4 py-6 text-center text-[var(--color-muted)]">
          Denne filtypen kan ikke vises i appen. Del eller last den ned for å åpne den.
        </p>
      )}
      <FileActions src={src} name={name} type={type} />
    </div>
  );
}

function FileActions({ src, name, type }: { src: string; name: string; type: string }) {
  const [canShare, setCanShare] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Bare tilby deling der nettleseren kan dele filer (iPhone/Mac Safari, Android).
    try {
      setCanShare(typeof navigator.canShare === "function" && navigator.canShare({ files: [new File([""], "x.pdf", { type: "application/pdf" })] }));
    } catch {
      setCanShare(false);
    }
  }, []);

  async function share() {
    setError(null);
    try {
      const res = await fetch(src);
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      await navigator.share({ files: [new File([blob], name, { type: type || blob.type })] });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return; // brukeren lukket delingsarket
      setError("Klarte ikke å dele fila. Prøv «Last ned».");
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        {canShare ? (
          <button type="button" onClick={share} className={buttonClass("secondary", "default", "flex-1")}>
            <Share className="h-4 w-4" aria-hidden /> Del / lagre
          </button>
        ) : null}
        {/* download-attributt: lastes ned uten å forlate appen (en vanlig lenke ville åpnet fila over hele appen). */}
        <a href={`${src}?last-ned`} download={name} className={buttonClass("secondary", "default", "flex-1")}>
          <Download className="h-4 w-4" aria-hidden /> Last ned
        </a>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-[var(--color-danger)]">
          {error}
        </p>
      ) : null}
    </div>
  );
}

type PdfState = { status: "loading" } | { status: "error" } | { status: "ready"; pages: string[]; total: number };

function PdfPages({ src, name }: { src: string; name: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<PdfState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    const urls: string[] = [];
    let destroy: (() => void) | undefined;

    (async () => {
      try {
        const [pdfjs, res] = await Promise.all([import("pdfjs-dist/legacy/build/pdf.mjs"), fetch(src)]);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        if (!pdfjs.GlobalWorkerOptions.workerPort) {
          pdfjs.GlobalWorkerOptions.workerPort = new Worker(new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url), {
            type: "module",
          });
        }
        const task = pdfjs.getDocument({ data: new Uint8Array(await res.arrayBuffer()) });
        destroy = () => void task.destroy();
        const pdf = await task.promise;
        if (cancelled) return;

        // Skarpt nok til å zoome inn med to fingre, men med tak så mange sider ikke
        // sprenger minnet på iPhone (lerreter er dyre der — derfor gjøres de om til bilder).
        const cssWidth = ref.current?.clientWidth || 400;
        const zoom = pdf.numPages <= 6 ? 2 : 1;
        const targetPx = Math.min(cssWidth * Math.min(window.devicePixelRatio || 1, 3) * zoom, 2400);

        for (let n = 1; n <= pdf.numPages; n++) {
          const page = await pdf.getPage(n);
          const base = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: targetPx / base.width });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          await page.render({ canvas, viewport }).promise;
          const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
          canvas.width = canvas.height = 0; // frigjør lerretet med en gang (iOS)
          page.cleanup();
          if (cancelled) return;
          if (!blob) throw new Error("toBlob");
          const url = URL.createObjectURL(blob);
          urls.push(url);
          setState({ status: "ready", pages: [...urls], total: pdf.numPages });
        }
      } catch (e) {
        if (!cancelled) {
          console.error("PDF-visning feilet", e);
          setState({ status: "error" });
        }
      }
    })();

    return () => {
      cancelled = true;
      destroy?.();
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [src]);

  return (
    <div ref={ref} className="flex flex-col gap-3">
      {state.status === "error" ? (
        <p role="alert" className="rounded-2xl bg-[var(--color-surface)] px-4 py-6 text-center text-[var(--color-danger)]">
          Klarte ikke å vise PDF-en. Prøv «Del / lagre» eller «Last ned».
        </p>
      ) : null}
      {state.status === "ready"
        ? state.pages.map((url, i) => (
            // eslint-disable-next-line @next/next/no-img-element -- lokalt tegnet side (blob-URL)
            <img
              key={url}
              src={url}
              alt={`${name}, side ${i + 1} av ${state.total}`}
              className="w-full rounded-xl bg-white shadow-sm ring-1 ring-[var(--color-border)]"
            />
          ))
        : null}
      {state.status === "loading" || (state.status === "ready" && state.pages.length < state.total) ? (
        <p className="py-6 text-center text-sm text-[var(--color-muted)]" aria-live="polite">
          Åpner PDF …
        </p>
      ) : null}
    </div>
  );
}
