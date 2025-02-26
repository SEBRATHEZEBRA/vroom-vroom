import { daysNumberConversion } from '@/components/activitySummary/constants';
import { AthleteActivity } from '@/lib/fetchAthleteActivities'

export const getFirstWeekdayAndDaysInCertainMonth = (): { firstWeekday: number, daysInMonth: number } => {
  const now = new Date();
  const firstDay = new Date(now.getFullYear(), now.getMonth(), 1).getDay();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const firstWeekday = daysNumberConversion[firstDay];

  return { 
    firstWeekday,
    daysInMonth
  };
};

export const renderMonthlySummary = (activityMap: Map<string | number, AthleteActivity[]>) => {
  const { firstWeekday, daysInMonth } = getFirstWeekdayAndDaysInCertainMonth();
  let currentDay = 1;
  
  return (
    <div className="flex flex-col">
      { Array.from({ length: Math.ceil((daysInMonth + firstWeekday) / 7) }).map((_, rowIndex) => (
        <div key={rowIndex} className="flex flex-row items-center">
          { Array.from({ length: 7 }).map((_, colIndex) => {
            const dayNumber = rowIndex * 7 + colIndex + 1 - firstWeekday;

            if ((rowIndex === 0 && colIndex < firstWeekday) || (dayNumber > daysInMonth)) {
              return <div key={colIndex} className="rounded-lg bg-gray-600 w-10 h-10 m-4"></div>;
            }

            return (
              <div key={colIndex} className="flex flex-col items-center">
                <div 
                  className={`text-black rounded-lg w-10 h-10 ${activityMap.get(currentDay) ? "bg-green-400" : "bg-slate-300"} border border-gray-300 shadow-md m-4 flex items-center justify-center`}
                >
                  {currentDay++}
                </div>
              </div>
            );
          })}
        </div>
      ))}

    </div>
  );
}