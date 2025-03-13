import { AthleteActivity } from '@/lib/fetchAthleteActivities';

interface DayMarkerProps {
  showDayNumber: boolean;
  day: number | string;
  activityMap: Map<string | number, AthleteActivity[]>;
}

// TODO: Create variants for different sizes
export const DayMarker = ({ showDayNumber=false, day, activityMap }: DayMarkerProps) => {
  return (
    <div className="flex flex-col items-center">
      <div 
        className={`text-black rounded-lg w-10 h-10 ${activityMap.has(day) ? "bg-green-400" : "bg-slate-300"} border border-gray-300 shadow-md m-4 flex items-center justify-center`}
      >
        {showDayNumber ? day : null}
      </div>
    </div>
  );
}