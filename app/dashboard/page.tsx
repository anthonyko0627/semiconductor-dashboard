import { KpiCards } from "@/components/KpiCards";
import { LineTable } from "@/components/LineTable";

export default function DashboardPage() {
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">반도체 공정 대시보드</h1>
      <KpiCards />
      <LineTable />
    </>
  );
}
