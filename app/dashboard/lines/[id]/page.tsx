import { notFound } from "next/navigation";
import { LineDetail } from "@/components/LineDetail";
import { LINES } from "@/lib/lines";

export function generateStaticParams() {
  return LINES.map((line) => ({ id: line.id }));
}

export default async function LinePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!LINES.some((line) => line.id === id)) notFound();
  return <LineDetail id={id} />;
}
