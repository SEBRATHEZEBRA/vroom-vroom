import { NextResponse } from "next/server";

import { getStravaSession } from "@/lib/session";
import { isActivityPeriod, periodStart } from "@/lib/fetchAthleteActivities";
import { loadActivities } from "@/lib/sync";
import { stravaErrorResponse } from "@/lib/strava/errorResponse";
import { describeError } from "@/lib/errors";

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

    const { activities } = await loadActivities(session, periodStart(period));
    return NextResponse.json(activities);
  } catch (error) {
    const stravaResponse = stravaErrorResponse(error);
    if (stravaResponse) return stravaResponse;
    console.error("Error fetching activities:", describeError(error));
    return NextResponse.json({ error: "Error fetching activities" }, { status: 500 });
  }
}
