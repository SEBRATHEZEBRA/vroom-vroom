import { auth } from "@/auth";
import { isValidSession } from "@/lib/session";
import { redirect } from "next/navigation";
import { DashboardNav } from "@/components/dashboard/DashboardNav";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();

  if (!isValidSession(session)) {
    redirect("/login");
  }

  return (
    <>
      <DashboardNav athleteName={session.user?.name ?? undefined} />
      {children}
    </>
  );
}
