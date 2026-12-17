import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getCachedAnalyses, analyzeAndPersist } from "@/lib/sync";
import { fetchDetailedActivity } from "@/lib/strava/fetchDetailedActivity";

export async function GET(request: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;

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
    const { cached } = await getCachedAnalyses(userId, [stravaId]);
    const cachedAnalysis = cached.get(stravaId);
    if (cachedAnalysis) {
      const detailed = await fetchDetailedActivity(stravaId);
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
    const result = await analyzeAndPersist(stravaId, userId, []);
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
    console.error("Error analyzing activity:", error);
    return NextResponse.json(
      { error: "Error analyzing activity" },
      { status: 500 },
    );
  }
}
