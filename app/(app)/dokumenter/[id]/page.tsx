import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { z } from "zod";

import { TopBar } from "@/components/top-bar";
import { db } from "@/lib/db";
import { documents } from "@/lib/db/schema";
import { getFamily } from "@/lib/session";

import { DocumentViewer } from "./document-viewer";

export const metadata = { title: "Dokument" };

// Visning inne i appen med tilbakeknapp. Åpnes PDF-en rett (/api/filer/[id]), tar
// iPhone-ens PDF-visning over hele Hjem-skjerm-appen uten noen vei tilbake.
export default async function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }] = await Promise.all([params, getFamily()]);
  if (!z.uuid().safeParse(id).success) notFound();
  const [doc] = await db.select().from(documents).where(eq(documents.id, id));
  if (!doc) notFound();

  return (
    <>
      <TopBar title={doc.name} back={doc.homework_week_id ? "/lekser" : "/dokumenter"} />
      <main className="mx-auto max-w-xl px-2 py-3">
        <DocumentViewer id={doc.id} name={doc.name} contentType={doc.content_type ?? ""} />
      </main>
    </>
  );
}
