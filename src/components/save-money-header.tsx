import { Link } from "@tanstack/react-router";
import { ArrowRight, LogIn } from "lucide-react";

export function SaveMoneyHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/85 backdrop-blur-xl">
      <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-5 py-3.5 sm:px-8">
        <Link to="/save-money" className="flex min-w-0 items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-emerald-glow to-primary font-display text-lg font-black text-primary-foreground">S</span>
          <span className="min-w-0">
            <span className="block truncate font-display text-lg font-bold leading-tight">Save Money Club</span>
            <span className="hidden text-[0.6rem] uppercase tracking-[0.22em] text-muted-foreground sm:block">Refer · Level up · Earn</span>
          </span>
        </Link>
        <nav className="flex shrink-0 items-center gap-2">
          <Link to="/login" className="btn-soft text-sm"><LogIn className="h-4 w-4" /> Login</Link>
          <Link to="/signup-save-money" search={{}} className="btn-premium text-sm">
            <span className="hidden sm:inline">Register here</span><span className="sm:hidden">Register</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </nav>
      </div>
    </header>
  );
}
