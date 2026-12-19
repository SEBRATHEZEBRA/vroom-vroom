import { NextResponse } from "next/server";
import { getStravaSession } from "@/lib/session";
import { loadActivityAnalysis } from "@/lib/sync";
import { stravaErrorResponse } from "@/lib/strava/errorResponse";
import { describeError } from "@/lib/errors";

export async function GET(request: Request) {
  try {
    const session = await getStravaSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const activityId = searchParams.get("activityId");
    const stravaId = Number(activityId);

    if (!activityId || !/^\d+$/.test(activityId) || !Number.isSafeInteger(stravaId)) {
      return NextResponse.json(
        { error: "activityId must be a numeric Strava activity id" },
        { status: 400 },
      );
    }

    const result = await loadActivityAnalysis(session, stravaId);
    if (!result) {
      return NextResponse.json({ error: "Activity not found" }, { status: 404 });
    }
    return NextResponse.json(result);
  } catch (error) {
    const stravaResponse = stravaErrorResponse(error);
    if (stravaResponse) return stravaResponse;
    console.error("Error analyzing activity:", describeError(error));
    return NextResponse.json(
      { error: "Error analyzing activity" },
      { status: 500 },
    );
  }
}
