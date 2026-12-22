import { notFound } from "next/navigation";
import { LineDetail } from "@/components/LineDetail";
import { getLines } from "@/lib/get-lines";

export default async function LinePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { lines } = await getLines();
  if (!lines.some((line) => line.id === id)) notFound();
  return <LineDetail id={id} />;
}
