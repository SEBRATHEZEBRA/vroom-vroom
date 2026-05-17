"use client";

import Link from "next/link";
import { Activity } from "lucide-react";
import { cn } from "@/lib/utils";

interface DashboardNavProps {
  athleteName?: string;
}

export function DashboardNav({ athleteName }: DashboardNavProps) {
  return (
    <nav className="sticky top-0 z-50 border-b border-border bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/dashboard" className="flex items-center gap-2 group">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 transition-colors group-hover:bg-primary/20">
            <Activity className="h-4 w-4 text-primary" />
          </div>
          <span className="text-sm font-semibold tracking-tight">vroom-vroom</span>
        </Link>

        <div className="flex items-center gap-4">
          {athleteName && (
            <span className="text-xs text-muted-foreground">{athleteName}</span>
          )}
          <form action="/api/auth/signout" method="POST">
            <button
              type="submit"
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium",
                "text-muted-foreground hover:text-foreground",
                "transition-colors"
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
