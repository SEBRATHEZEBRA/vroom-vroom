import Image from 'next/image';
import Link from 'next/link';

import { auth } from '@/auth';
import { SignOut } from '@/components/buttons/signOut';
import { SignIn } from '@/components/buttons/signIn';

export const NavBar = async() => {
  const session = await auth();

  return (
    <nav className="flex items-center justify-between p-4">
      <Link href="/">
        <Image 
          className="rounded-lg" 
          src="/vroom-vroom.jpg" 
          alt="vroom-vroom logo" 
          width={100} 
          height={100}
        />
      </Link>
      { session?.user ? 
        <SignOut />
        :
        <SignIn />
      }
    </nav>
  );
}