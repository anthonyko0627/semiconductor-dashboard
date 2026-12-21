import { Clock } from "@/components/Clock";
import { Sidebar } from "@/components/Sidebar";
import { LineStoreProvider } from "@/store/line-store";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <LineStoreProvider>
      <div className="min-h-screen md:flex">
        <Sidebar />
        <main className="min-w-0 flex-1 px-4 pt-4 pb-8 md:px-6 md:pb-12">
          <div className="mx-auto max-w-[1120px]">
            <div className="mb-3 flex min-h-7 justify-end">
              <Clock />
            </div>
            {children}
          </div>
        </main>
      </div>
    </LineStoreProvider>
  );
}
