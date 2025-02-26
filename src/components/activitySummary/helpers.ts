import { AthleteActivity } from '@/lib/fetchAthleteActivities';

export const createActivityMap = (activities: AthleteActivity[], period: string) => {
  const activityMap = new Map();
  let totalDistance = 0;

  switch (period) {
    case "weekly":
      totalDistance = 0;
      activities.forEach((activity) => {
        const date = new Date(activity.start_date_local);
        const day = date.toLocaleDateString("en-GB", { weekday: "long" });
        
        if (activityMap.has(day)) {
          activityMap.set(day, [...activityMap.get(day),activity]);
        } else {
          activityMap.set(day, [activity]);
        }
        totalDistance += activity.distance;
      });
      break;
    case "monthly":
      totalDistance = 0;
      activities.forEach((activity) => {
        const date = new Date(activity.start_date_local);
        const day = date.getDate();

        if (activityMap.has(day)) {
          activityMap.set(day, [...activityMap.get(day), activity]);
        } else {
          activityMap.set(day, [activity]);
        }
        totalDistance += activity.distance;
      });
      break;
    case "annual":

      break;
  }

  return { activityMap, totalDistance };
}