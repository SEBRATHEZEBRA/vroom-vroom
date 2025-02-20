import { signIn } from "@/auth"
 
export const SignIn = () => {
  return (
    <form
      action={async () => {
        "use server"
        await signIn("strava")
      }}
    >
      <button className="hover:scale-125" type="submit">Signin with Strava</button>
    </form>
  )
} 