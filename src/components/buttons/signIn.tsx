import { signIn } from "@/auth";
import Image from "next/image";

export const SignIn = () => {
  return (
    <form
      action={async () => {
        "use server";
        await signIn("strava");
      }}
    >
      <button
        type='submit'
        className='block transition-transform hover:-translate-y-0.5 active:translate-y-0'
      >
        <Image
          src='/connect-with-strava.png'
          alt='Connect with Strava'
          width={200}
          height={50}
        />
      </button>
    </form>
  );
};
