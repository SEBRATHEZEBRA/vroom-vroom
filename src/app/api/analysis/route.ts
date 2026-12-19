import { NextResponse } from "next/server";
import { getStravaSession } from "@/lib/session";
import { getCachedAnalyses, analyzeAndPersist } from "@/lib/sync";
import { fetchDetailedActivity } from "@/lib/strava/fetchDetailedActivity";
import { StravaApiError } from "@/lib/strava/client";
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

    // Check the user's own DB cache first
    const { cached } = await getCachedAnalyses(session.userId, [stravaId]);
    const cachedAnalysis = cached.get(stravaId);
    if (cachedAnalysis) {
      const detailed = await fetchDetailedActivity(session.accessToken, stravaId);
      if (!detailed) {
        return NextResponse.json(
          { error: "Activity not found" },
          { status: 404 },
        );
      }
      return NextResponse.json({
        activity: detailed,
        analysis: cachedAnalysis,
        fromCache: true,
      });
    }

    // Not cached — analyze and persist
    const result = await analyzeAndPersist(session, stravaId, []);
    if (!result) {
      return NextResponse.json(
        { error: "Activity not found" },
        { status: 404 },
      );
    }

    return NextResponse.json({
      activity: result.detailed,
      analysis: result.analysis,
      fromCache: false,
    });
  } catch (error) {
    // Strava outages aren't "not found": report them as upstream failures
    if (error instanceof StravaApiError) {
      if (error.status === 401) {
        // Token revoked or invalid on Strava's side: the user must sign in again
        return NextResponse.json(
          { error: "Strava authorization expired, sign in again" },
          { status: 401 },
        );
      }
      const rateLimited = error.status === 429;
      return NextResponse.json(
        {
          error: rateLimited
            ? "Strava rate limit reached, try again shortly"
            : "Strava is unavailable, try again shortly",
        },
        { status: rateLimited ? 503 : 502 },
      );
    }
    console.error("Error analyzing activity:", describeError(error));
    return NextResponse.json(
      { error: "Error analyzing activity" },
      { status: 500 },
    );
  }
}
