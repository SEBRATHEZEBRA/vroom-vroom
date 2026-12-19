import { NextResponse } from "next/server";
import { getStravaSession } from "@/lib/session";
import { getDashboardData } from "@/lib/dashboard";
import { stravaErrorResponse } from "@/lib/strava/errorResponse";
import { describeError } from "@/lib/errors";

export async function GET() {
  try {
    const session = await getStravaSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(await getDashboardData(session));
  } catch (error) {
    const stravaResponse = stravaErrorResponse(error);
    if (stravaResponse) return stravaResponse;
    console.error("Error building dashboard data:", describeError(error));
    return NextResponse.json(
      { error: "Error building dashboard data" },
      { status: 500 },
    );
  }
}
