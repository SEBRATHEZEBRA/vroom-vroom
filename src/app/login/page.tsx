import { auth } from '@/auth';
import { SignIn } from '@/components/buttons/signIn';
import { redirect } from 'next/navigation';

export default async function Home() {
  const session = await auth();
  
  if (session) {
    redirect('/');
  }
  return (
    <div className="flex justify-center items-center bg-gradient-to-b from-indigo-500 to-indigo-800 min-h-screen">
      <SignIn />
    </div>
  );
}
