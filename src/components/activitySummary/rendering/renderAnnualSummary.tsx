import { DayMarker } from '@/components/activitySummary/components/dayMarker';
import { getFirstWeekdayAndDaysInCertainMonth } from '@/components/activitySummary/helpers';
import { AthleteActivity } from '@/lib/fetchAthleteActivities';

const getDaysInCurrentYear = (): number => {
  const year = new Date().getFullYear();
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365;
};

export const renderAnnualSummary = (activityMap: Map<string | number, AthleteActivity[]>) => {
  const now = new Date();
  const year = now.getFullYear();
  const daysInYear = getDaysInCurrentYear();
  let month = 0, day = 1;

  const firstWeekdayResult = getFirstWeekdayAndDaysInCertainMonth(month, year);
  const firstWeekday = firstWeekdayResult.firstWeekday;
  let daysInMonth = firstWeekdayResult.daysInMonth;

  return (
    <div className="flex flex-row mt-3">
      {Array.from({ length: Math.ceil(daysInYear / 7) }).map((_, rowIndex) => (
        <div key={rowIndex} className="flex flex-col">
          {Array.from({ length: 7 }).map((_, colIndex) => {
            const dayOfYear = rowIndex * 7 + colIndex + 1 - firstWeekday;
            if (dayOfYear > daysInYear) return null;

            const key = `${month}-${day}`;
            const hasActivity = activityMap.has(key);

            if (rowIndex === 0 && colIndex < firstWeekday) {
              return <div key={dayOfYear} className="w-4 h-4 m-[2px]" />;
            }

            if (day === daysInMonth) {
              day = 1;
              ++month;
              ({ daysInMonth } = getFirstWeekdayAndDaysInCertainMonth(month, year));
            }
            else {
              ++day;
            }

            return (
              <div
                key={dayOfYear}
                className={`rounded-md w-4 h-4 m-[2px] flex items-center justify-center ${
                  hasActivity ? 'bg-green-500' : 'bg-gray-600'
                }`}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
};
