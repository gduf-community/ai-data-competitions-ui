import { notFound } from "next/navigation";
import { z } from "zod";

import { AdminAwardReport } from "@/components/admin/official-awards/report-admin";

export default async function OfficialAwardPersonPage({ params }: { params: Promise<{ personId: string }> }) {
  const { personId } = await params;
  if (!z.uuid().safeParse(personId).success) notFound();
  return <AdminAwardReport target={{ kind: "person", personId }} />;
}
