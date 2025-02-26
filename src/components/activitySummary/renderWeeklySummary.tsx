import { weekdays } from '@/components/activitySummary/constants';
import { AthleteActivity } from '@/lib/fetchAthleteActivities'

export const renderWeeklySummary = (activityMap: Map<string | number, AthleteActivity[]>) => {
  return (
    <div className="flex">
      { weekdays.map((day) => {
          return (
            <div className="flex flex-col items-center" key={day}>
              <h2 className="p-3">{day[0]}</h2>
              <div className={`rounded-lg w-10 h-10 ${activityMap.get(day) ? "bg-green-400" : "bg-slate-300" } border border-gray-300 shadow-md m-4`}/>
            </div>
          );
        })
      }
    </div>
  );
}