import { daysNumberConversion } from '@/components/activitySummary/constants';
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
      totalDistance = 0;
      activities.forEach((activity) => {
        const date = new Date(activity.start_date_local);
        const day = date.getDate();
        const month = date.getMonth();
        const key = `${month}-${day}`;

        if (activityMap.has(key)) {
          activityMap.set(key, [...activityMap.get(key), activity]);
        } else {
          activityMap.set(key, [activity]);
        }
        totalDistance += activity.distance;
      });
      break;
  }

  return { activityMap, totalDistance };
}

export const getFirstWeekdayAndDaysInCertainMonth = (
  month?: number, 
  year?: number
): { firstWeekday: number, daysInMonth: number } => {
  
  const now = new Date();
  const selectedYear = year ?? now.getFullYear();
  const selectedMonth = month ?? now.getMonth();

  const firstDay = new Date(selectedYear, selectedMonth, 1).getDay();
  const daysInMonth = new Date(selectedYear, selectedMonth + 1, 0).getDate();

  const firstWeekday = daysNumberConversion[firstDay];

  return { 
    firstWeekday, 
    daysInMonth 
  };
};