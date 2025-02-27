import { weekdays } from '@/components/activitySummary/constants';
import { DayMarker } from '@/components/activitySummary/components/dayMarker';
import { AthleteActivity } from '@/lib/fetchAthleteActivities'

export const renderWeeklySummary = (activityMap: Map<string | number, AthleteActivity[]>) => {
  return (
    <div className="flex">
      { weekdays.map((day) => {
          return (
            <div className="flex flex-col items-center" key={day}>
              <h2 className="p-3">{day[0]}</h2>
              <DayMarker showDayNumber={false} day={day} activityMap={activityMap} />
            </div>
          );
        })
      }
    </div>
  );
}