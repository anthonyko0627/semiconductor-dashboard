import { redirect } from "next/navigation";

// 첫 화면 없이 바로 대시보드로 보냅니다.
export default function HomePage() {
  redirect("/dashboard");
}
