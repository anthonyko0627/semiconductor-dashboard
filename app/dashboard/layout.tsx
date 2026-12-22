import { Clock } from "@/components/Clock";
import { Sidebar } from "@/components/Sidebar";
import { getLines } from "@/lib/get-lines";
import { LineStoreProvider } from "@/store/line-store";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { lines, isExample } = await getLines();

  return (
    <LineStoreProvider lines={lines}>
      <div className="min-h-screen md:flex">
        <Sidebar />
        <main className="min-w-0 flex-1 px-4 pt-4 pb-8 md:px-6 md:pb-12">
          <div className="mx-auto max-w-[1120px]">
            <div className="mb-3 flex min-h-7 flex-wrap items-center justify-end gap-x-4">
              {isExample && <p className="mr-auto text-sm text-sub">Supabase 미연결: 예시 데이터</p>}
              <Clock />
            </div>
            {children}
          </div>
        </main>
      </div>
    </LineStoreProvider>
  );
}
