import { redirect } from "next/navigation";
import { getStravaSession } from "@/lib/session";
import { getDashboardData } from "@/lib/dashboard";
import { describeError } from "@/lib/errors";
import { Dashboard } from "@/components/dashboard/Dashboard";

export default async function DashboardPage() {
  const session = await getStravaSession();
  if (!session) {
    redirect("/login");
  }

  // Load the data while rendering, so the browser gets it with the page
  // instead of fetching it after the JavaScript loads. loading.tsx shows a
  // skeleton meanwhile. On failure the client retries through the API.
  const initialData = await getDashboardData(session).catch((err) => {
    console.error("Error preloading dashboard data:", describeError(err));
    return null;
  });

  return <Dashboard initialData={initialData} />;
}
