import SignIn from '@/components/sign-in';
import { auth } from '@/auth';
import Image from 'next/image';
import { SignOut } from '@/components/sign-out';

export default async function Home() {
  const session = await auth();

  return (
    <div>
      {session?.user ? 
      <>
        <p>Hi {session.user.name}</p>
        <p>Session Info: {JSON.stringify(session.user)}</p>
        <p>Token Info: {JSON.stringify(session.accessToken)}</p>
        <Image src={session.user.image || ""} alt="strava profile picture" width={500} height={500} />
        <SignOut />
      </>
      :
      <SignIn />
    }
    </div>
  );
}
