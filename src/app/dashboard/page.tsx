import { auth } from "@/auth";
import { isValidSession } from "@/lib/session";
import { redirect } from "next/navigation";
import { Dashboard } from "@/components/dashboard/Dashboard";

export default async function DashboardPage() {
  const session = await auth();

  if (!isValidSession(session)) {
    redirect("/login");
  }

  return <Dashboard />;
}
