"use client";

import Link from "next/link";
import { Activity } from "lucide-react";
import { cn } from "@/lib/utils";
import { signOutAction } from "@/app/actions";

interface DashboardNavProps {
  athleteName?: string;
}

export function DashboardNav({ athleteName }: DashboardNavProps) {
  return (
    <nav className='sticky top-0 z-50 border-b-2 border-border bg-background'>
      <div className='mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8'>
        <Link href='/dashboard' className='flex items-center gap-2 group'>
          <div className='flex h-8 w-8 items-center justify-center rounded border-2 border-border bg-primary text-primary-foreground retro-shadow-sm transition-transform group-hover:-translate-y-0.5'>
            <Activity className='h-4 w-4' />
          </div>
          <span className='text-sm font-extrabold tracking-widest uppercase'>
            vroom-vroom
          </span>
        </Link>

        <div className='flex items-center gap-4'>
          {athleteName && (
            <span className='text-xs font-mono text-muted-foreground'>
              {athleteName}
            </span>
          )}
          <form action={signOutAction}>
            <button
              type='submit'
              className={cn(
                "rounded border-2 border-border px-3 py-1 text-xs font-bold uppercase tracking-wider",
                "bg-card text-foreground retro-shadow-sm",
                "hover:-translate-y-0.5 hover:translate-x-0 transition-transform active:translate-y-0",
              )}
            >
              Sign out
            </button>
          </form>
        </div>
      </div>
    </nav>
  );
}
