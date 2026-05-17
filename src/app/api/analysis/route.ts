import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { fetchDetailedActivity } from "@/lib/strava/fetchDetailedActivity";
import { analyzeSession } from "@/lib/intelligence";

export async function GET(request: Request) {
  try {
    const session = await auth();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const activityId = searchParams.get("activityId");

    if (!activityId) {
      return NextResponse.json(
        { error: "activityId is required" },
        { status: 400 }
      );
    }

    const detailed = await fetchDetailedActivity(Number(activityId));
    if (!detailed) {
      return NextResponse.json(
        { error: "Activity not found" },
        { status: 404 }
      );
    }

    const analysis = analyzeSession(detailed);

    return NextResponse.json({
      activity: detailed,
      analysis,
    });
  } catch (error) {
    console.error("Error analyzing activity:", error);
    return NextResponse.json(
      { error: "Error analyzing activity" },
      { status: 500 }
    );
  }
}
