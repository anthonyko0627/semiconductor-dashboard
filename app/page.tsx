import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto max-w-[1120px] px-6 py-12">
      <h1 className="mb-4 text-2xl font-bold">반도체 공정 대시보드</h1>
      <Link href="/dashboard" className="underline underline-offset-4">
        대시보드로 이동
      </Link>
    </main>
  );
}
