import { signIn } from "@/auth"
import Image from 'next/image'
 
export const SignIn = () => {
  return (
    <form
      action={async () => {
        "use server"
        await signIn("strava")
      }}
    >
      <button className="hover:scale-125" type="submit">
        <Image src="/connect-with-strava.png" alt="Connect with Strava" width={200} height={50} />
      </button>
    </form>
  )
} 