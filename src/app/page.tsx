import { NavBar } from '@/components/navbar/navBar';
import { ActivitySummary } from '@/components/activitySummary/activitySummary';

export default async function Home() {
  return (
    <div className="bg-gradient-to-b from-indigo-500 to-indigo-800 min-h-screen">
      <NavBar />
      <ActivitySummary />
    </div>
  );
}
