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

    const { searchParams } = new URL(request.url);
    const activityId = searchParams.get("activityId");

    if (!activityId) {
      return NextResponse.json(
        { error: "activityId is required" },
        { status: 400 },
      );
    }

    const stravaId = Number(activityId);

    // Check DB cache first
    const { cached } = await getCachedAnalyses([stravaId]);
    if (cached.has(stravaId)) {
      const detailed = await fetchDetailedActivity(stravaId);
      return NextResponse.json({
        activity: detailed,
        analysis: cached.get(stravaId),
        fromCache: true,
      });
    }

    // Not cached — analyze and persist
    const result = await analyzeAndPersist(stravaId, session.user.id, []);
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
