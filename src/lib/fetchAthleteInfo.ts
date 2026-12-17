import axios from "axios";
import { describeError } from "@/lib/errors";
import { auth } from "@/auth";

interface AthleteInfo {
  id: number;
  username: string;
  firstname: string;
  lastname: string;
  city: string;
  state: string;
  country: string;
  sex: string;
  profile: string;
  profile_medium: string;
  follower_count: number;
  friend_count: number;
  created_at: string;
}

export const fetchAthleteInfo = async (): Promise<AthleteInfo | undefined> => {
  try {
    const session = await auth();
    if (!session?.accessToken || (session as { error?: string }).error)
      return undefined;

    const response = await axios.get("https://www.strava.com/api/v3/athlete", {
      headers: {
        Authorization: `Bearer ${session?.accessToken}`,
      },
    });

    return response.data;
  } catch (err) {
    console.error("Error fetching athlete info:", describeError(err));

    return undefined;
  }
};
