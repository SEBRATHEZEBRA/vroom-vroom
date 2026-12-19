import { NextResponse } from "next/server";

import { getStravaSession } from "@/lib/session";
import { fetchActivities, isActivityPeriod } from "@/lib/fetchAthleteActivities";

export async function GET(request: Request) {
  try {
    const session = await getStravaSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const period = searchParams.get("period") ?? "weekly";
    if (!isActivityPeriod(period)) {
      return NextResponse.json(
        { error: "period must be one of weekly, monthly, annual" },
        { status: 400 },
      );
    }
    const activities = await fetchActivities(session.accessToken, period);
    
    return NextResponse.json(activities);
  } catch (error) {
    console.error("Error fetching activities:", error);
    return NextResponse.json({ error: "Error fetching activities" }, { status: 500 });
  }
}
