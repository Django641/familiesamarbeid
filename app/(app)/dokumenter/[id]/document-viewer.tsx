"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Share } from "lucide-react";

import { buttonClass } from "@/components/ui/button";
import { INLINE_FILE_TYPES } from "@/lib/config";

type Props = { id: string; name: string; contentType: string };
type Loaded = { status: "loading" } | { status: "error" } | { status: "ready"; file: File };

const INLINE = new Set<string>(INLINE_FILE_TYPES);
const PAGE_BATCH = 10; // sider som tegnes før «Vis flere sider» (minnet på iPhone)

/**
 * Viser et dokument inne i appen. Fila hentes én gang: PDF tegnes med pdf.js til bilder
 * (iPhone viser bare første side av en PDF i en iframe), og samme fil brukes til deling.
 * Navigering til selve fila (også «Last ned» på iPhone) kan ta over hele Hjem-skjerm-appen
 * uten vei tilbake — derfor delingsarket der det finnes (Lagre i Filer, Skriv ut, Åpne i …).
 */
export function DocumentViewer({ id, name, contentType }: Props) {
  const src = `/api/filer/${id}`;
  const type = contentType.split(";")[0].trim().toLowerCase();
  const isPdf = type === "application/pdf" || (!type && name.toLowerCase().endsWith(".pdf"));
  const [loaded, setLoaded] = useState<Loaded>({ status: "loading" });

  useEffect(() => {
    const abort = new AbortController();
    fetch(src, { signal: abort.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        setLoaded({ status: "ready", file: new File([blob], name, { type: type || blob.type }) });
      })
      .catch((e) => {
        if (abort.signal.aborted) return;
        console.error("Henting av dokument feilet", e);
        setLoaded({ status: "error" });
      });
    return () => abort.abort();
  }, [src, name, type]);

  const file = loaded.status === "ready" ? loaded.file : null;

  return (
    <div className="flex flex-col gap-3">
      {loaded.status === "error" ? (
        <p role="alert" className="rounded-2xl bg-[var(--color-surface)] px-4 py-6 text-center text-[var(--color-danger)]">
          Klarte ikke å hente dokumentet. Sjekk nettet og prøv igjen.
        </p>
      ) : !file ? (
        <p className="py-6 text-center text-sm text-[var(--color-muted)]" aria-live="polite">
          Åpner dokumentet …
        </p>
      ) : isPdf ? (
        <PdfPages file={file} />
      ) : !INLINE.has(type) ? (
        <p className="rounded-2xl bg-[var(--color-surface)] px-4 py-6 text-center text-[var(--color-muted)]">
          Denne filtypen kan ikke vises i appen. Del eller last den ned for å åpne den.
        </p>
      ) : type === "text/plain" ? (
        <TextFile file={file} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- privat fil via autentisert rute, ikke optimaliserbar
        <img src={src} alt={name} decoding="async" className="w-full rounded-xl bg-white" />
      )}
      {loaded.status !== "loading" ? <FileActions src={src} file={file} /> : null}
    </div>
  );
}

function FileActions({ src, file }: { src: string; file: File | null }) {
  const [canShare, setCanShare] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      setCanShare(!!file && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] }));
    } catch {
      setCanShare(false);
    }
  }, [file]);

  // Ingen await før share(): Safari krever at delingen starter rett etter trykket.
  function share() {
    if (!file) return;
    setError(null);
    navigator.share({ files: [file] }).catch((e: unknown) => {
      if (e instanceof DOMException && e.name === "AbortError") return; // brukeren lukket delingsarket
      setError("Klarte ikke å dele fila. Prøv igjen.");
    });
  }

  return (
    <div className="flex flex-col gap-2">
      {canShare ? (
        <button type="button" onClick={share} className={buttonClass("secondary")}>
          <Share className="h-4 w-4" aria-hidden /> Del / lagre
        </button>
      ) : (
        <a href={`${src}?last-ned`} download={file?.name} className={buttonClass("secondary")}>
          <Download className="h-4 w-4" aria-hidden /> Last ned
        </a>
      )}
      {error ? (
        <p role="alert" className="text-sm text-[var(--color-danger)]">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function TextFile({ file }: { file: File }) {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    file.text().then((t) => !cancelled && setText(t), () => !cancelled && setText(""));
    return () => {
      cancelled = true;
    };
  }, [file]);
  return (
    <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-2xl bg-[var(--color-surface)] p-4 text-sm">{text ?? "…"}</pre>
  );
}

type PdfDoc = Awaited<ReturnType<typeof import("pdfjs-dist/legacy/build/pdf.mjs").getDocument>["promise"]>;

function PdfPages({ file }: { file: File }) {
  const ref = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const [pages, setPages] = useState<string[]>([]);
  const [limit, setLimit] = useState(PAGE_BATCH);
  const [failed, setFailed] = useState(false);
  const urls = useRef<string[]>([]);

  // Åpne dokumentet.
  useEffect(() => {
    let cancelled = false;
    let destroy: (() => void) | undefined;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        const data = new Uint8Array(await file.arrayBuffer());
        if (cancelled) return;
        if (!pdfjs.GlobalWorkerOptions.workerPort) {
          pdfjs.GlobalWorkerOptions.workerPort = new Worker(new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url), {
            type: "module",
          });
        }
        // wasm: dekodere for skannede PDF-er (JBIG2/JPEG 2000). Kopieres til public/ av scripts/copy-pdfjs.mjs.
        const task = pdfjs.getDocument({ data, wasmUrl: "/pdfjs/wasm/", standardFontDataUrl: "/pdfjs/standard_fonts/" });
        destroy = () => void task.destroy().catch(() => {});
        const pdf = await task.promise;
        if (!cancelled) setDoc(pdf);
      } catch (e) {
        if (cancelled) return;
        console.error("PDF-visning feilet", e);
        setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      destroy?.();
      urls.current.forEach((u) => URL.revokeObjectURL(u));
      urls.current = [];
      setPages([]);
      setDoc(null);
    };
  }, [file]);

  // Tegn sidene som mangler, opp til `limit`. Hver side blir et bilde og lerretet frigjøres
  // med en gang — lerreter er dyre i minnet på iPhone.
  useEffect(() => {
    if (!doc) return;
    let cancelled = false;
    (async () => {
      try {
        const cssWidth = ref.current?.clientWidth || 400;
        const zoom = doc.numPages <= 4 ? 1.5 : 1; // skarpt nok til å zoome med to fingre i korte dokumenter
        const targetPx = Math.min(cssWidth * Math.min(window.devicePixelRatio || 1, 3) * zoom, 1800);
        for (let n = urls.current.length + 1; n <= Math.min(limit, doc.numPages); n++) {
          const page = await doc.getPage(n);
          const base = page.getViewport({ scale: 1 });
          let scale = targetPx / base.width;
          const maxPixels = 16_000_000; // iOS sin grense for ett lerret er ca. 16,7 millioner piksler
          if (base.width * base.height * scale * scale > maxPixels) scale = Math.sqrt(maxPixels / (base.width * base.height));
          const viewport = page.getViewport({ scale });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          await page.render({ canvas, viewport }).promise;
          const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
          canvas.width = canvas.height = 0;
          page.cleanup();
          if (cancelled) return;
          if (!blob) throw new Error("toBlob ga null");
          urls.current.push(URL.createObjectURL(blob));
          setPages([...urls.current]);
        }
      } catch (e) {
        if (cancelled) return;
        console.error("PDF-visning feilet", e);
        setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [doc, limit]);

  const total = doc?.numPages ?? 0;
  const rendering = !failed && (!doc || pages.length < Math.min(limit, total));

  return (
    <div ref={ref} className="flex flex-col gap-3">
      {pages.map((url, i) => (
        // eslint-disable-next-line @next/next/no-img-element -- lokalt tegnet side (blob-URL)
        <img
          key={url}
          src={url}
          alt={`${file.name}, side ${i + 1} av ${total}`}
          decoding="async"
          className="w-full rounded-xl bg-white shadow-sm ring-1 ring-[var(--color-border)]"
        />
      ))}
      {failed ? (
        <p role="alert" className="rounded-2xl bg-[var(--color-surface)] px-4 py-6 text-center text-[var(--color-danger)]">
          Klarte ikke å vise {pages.length ? "resten av " : ""}PDF-en. Prøv «Del / lagre» eller «Last ned».
        </p>
      ) : rendering ? (
        <p className="py-6 text-center text-sm text-[var(--color-muted)]" aria-live="polite">
          Åpner PDF …
        </p>
      ) : pages.length < total ? (
        <button type="button" onClick={() => setLimit((l) => l + PAGE_BATCH)} className={buttonClass("secondary")}>
          Vis flere sider ({pages.length} av {total})
        </button>
      ) : null}
    </div>
  );
}
