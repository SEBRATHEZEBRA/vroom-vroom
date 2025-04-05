import { NavBar } from '@/components/navbar/navBar';
import { ActivitySummary } from '@/components/activitySummary/activitySummary';

export default async function Home() {
  return (
    <>
      <NavBar />
      <ActivitySummary />
    </>
  );
}
