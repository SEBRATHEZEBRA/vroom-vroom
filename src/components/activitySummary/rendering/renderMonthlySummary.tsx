import { DayMarker } from '@/components/activitySummary/components/dayMarker';
import { getFirstWeekdayAndDaysInCertainMonth } from '@/components/activitySummary/helpers';
import { AthleteActivity } from '@/lib/fetchAthleteActivities'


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
                <DayMarker showDayNumber={true} day={currentDay++} activityMap={activityMap} />
              </div>
            );
          })}
        </div>
      ))}

    </div>
  );
}