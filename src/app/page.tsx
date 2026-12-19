import { auth } from "@/auth";
import { isValidSession } from "@/lib/session";
import { redirect } from "next/navigation";

export default async function Home() {
  const session = await auth();

  if (!isValidSession(session)) {
    redirect("/login");
  }

  redirect("/dashboard");
}
