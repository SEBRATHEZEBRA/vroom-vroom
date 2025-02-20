import { signOut } from "@/auth"
 
export const SignOut = () => {
  return (
    <form
      action={async () => {
        "use server"
        await signOut()
      }}
    >
      <button className="hover:scale-125" type="submit">Sign Out</button>
    </form>
  )
}