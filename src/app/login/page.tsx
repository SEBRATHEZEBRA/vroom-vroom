import { auth } from "@/auth";
import { isValidSession } from "@/lib/session";
import { SignIn } from "@/components/buttons/signIn";
import { redirect } from "next/navigation";
import { Activity, Zap, TrendingUp, Brain } from "lucide-react";

export default async function LoginPage() {
  const session = await auth();

  if (isValidSession(session)) {
    redirect("/");
  }

  return (
    <div className='min-h-screen bg-background flex flex-col items-center justify-center px-4 py-16'>
      {/* Brand */}
      <div className='mb-10 text-center space-y-2'>
        <div className='flex items-center justify-center gap-3'>
          <div className='flex h-11 w-11 items-center justify-center rounded-lg border-2 border-border bg-primary retro-shadow'>
            <Activity className='h-5 w-5 text-primary-foreground' />
          </div>
          <span className='font-sans text-3xl font-extrabold uppercase tracking-widest text-foreground'>
            vroom-vroom
          </span>
        </div>
        <p className='font-mono text-[11px] uppercase tracking-[0.25em] text-muted-foreground'>
          Session Intelligence for Runners
        </p>
      </div>

      {/* Main card */}
      <div className='w-full max-w-sm rounded-xl border-2 border-border bg-card retro-shadow p-8'>
        <h1 className='font-sans text-2xl font-extrabold uppercase tracking-tight text-foreground mb-1'>
          Train Smarter.
        </h1>
        <h2 className='font-sans text-2xl font-extrabold uppercase tracking-tight text-primary mb-5'>
          Race Faster.
        </h2>
        <p className='text-sm text-muted-foreground leading-relaxed mb-8'>
          Connect your Strava account and unlock automatic pace analysis,
          recovery tracking, and weekly training insights — no manual logging
          required.
        </p>

        {/* Features */}
        <div className='grid grid-cols-3 gap-2 mb-8'>
          {[
            { icon: Zap, label: "Pace Analysis" },
            { icon: TrendingUp, label: "Load Tracking" },
            { icon: Brain, label: "AI Insights" },
          ].map(({ icon: Icon, label }) => (
            <div
              key={label}
              className='rounded border-2 border-border bg-muted/40 p-3 flex flex-col items-center gap-2'
            >
              <Icon className='h-4 w-4 text-primary' />
              <span className='text-[9px] font-bold uppercase tracking-wider text-muted-foreground text-center leading-tight'>
                {label}
              </span>
            </div>
          ))}
        </div>

        {/* CTA */}
        <div className='flex flex-col items-center gap-3'>
          <SignIn />
          <p className='text-[10px] text-muted-foreground uppercase tracking-widest'>
            Requires a free Strava account
          </p>
        </div>
      </div>

      <p className='mt-8 text-[10px] text-muted-foreground uppercase tracking-widest'>
        Read-only access · Your data stays private
      </p>
    </div>
  );
}
