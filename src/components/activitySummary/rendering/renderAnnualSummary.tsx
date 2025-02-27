import { AthleteActivity } from '@/lib/fetchAthleteActivities';

export const renderAnnualSummary = (activityMap: Map<string | number, AthleteActivity[]>) => {
  console.log("activity map: ", activityMap);
  return (
      <div className="flex">
        {/* { weekdays.map((day) => {
            return (
              <div className="flex flex-col items-center" key={day}>
                <div className={`rounded-lg w-10 h-10 ${activityMap.get(day) ? "bg-green-400" : "bg-white" } border border-gray-300 shadow-md m-4`}/>
              </div>
            );
          })
        } */}
      </div>
    );
}