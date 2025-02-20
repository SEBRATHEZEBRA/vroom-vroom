import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { fetchWeeklyActivities } from '@/lib/fetchAthleteActivities';

export async function GET() {
  try {
    const session = await auth();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const activities = await fetchWeeklyActivities();
    return NextResponse.json(activities);
  } catch (error) {
    console.error("Error fetching activities:", error);
    return NextResponse.json({ error: "Error fetching activities" }, { status: 500 });
  }
}
