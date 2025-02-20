import { AthleteActivity } from '@/lib/fetchAthleteActivities';

export const weekdays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

export const createActivityMap = (activities: AthleteActivity[]) => {
  const activityMap = new Map();
  let totalDistance = 0;
  activities.forEach((activity) => {
    const date = new Date(activity.start_date_local);
    const day = date.toLocaleDateString("en-GB", { weekday: "long" });
    if (activityMap.has(day)) {
      activityMap.set(day, activityMap.get(day).push(activity));
    } else {
      activityMap.set(day, [activity]);
    }
    totalDistance += activity.distance;
  });

  return { activityMap, totalDistance };
}