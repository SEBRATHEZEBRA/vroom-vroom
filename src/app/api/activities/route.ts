import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { fetchActivities } from '@/lib/fetchAthleteActivities';

export async function GET(request: Request) {
  try {
    const session = await auth();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const period = (searchParams.get("period") as "weekly" | "monthly" | "annual") || "weekly";
    const activities = await fetchActivities(period);
    
    return NextResponse.json(activities);
  } catch (error) {
    console.error("Error fetching activities:", error);
    return NextResponse.json({ error: "Error fetching activities" }, { status: 500 });
  }
}
