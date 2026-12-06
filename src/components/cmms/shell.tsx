import { Link, useRouterState } from "@tanstack/react-router";
import { CalendarClock, Factory, Gauge, LayoutDashboard, Wrench } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Toaster } from "sonner";
import { CompleteDialog, ComposerDialog } from "@/components/cmms/dialogs";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { useCmms } from "@/lib/cmms/store";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/", label: "Board", icon: LayoutDashboard },
  { to: "/assets", label: "Assets", icon: Factory },
  { to: "/work", label: "Work", icon: Wrench },
  { to: "/schedule", label: "Schedule", icon: CalendarClock },
  { to: "/lifecycle", label: "Lifecycle", icon: Gauge },
] as const;

function shiftName(hour: number) {
  if (hour >= 6 && hour < 14) return "Days";
  if (hour >= 14 && hour < 22) return "Swing";
  return "Nights";
}

function Clock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, []);
  if (!now) return <span className="font-mono text-sm text-muted">River Works</span>;
  const label = now.toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
  return (
    <p className="text-right">
      <time className="block font-mono text-sm tabular-nums text-fg" dateTime={now.toISOString()}>
        {label}
      </time>
      <span className="text-xs text-muted">{shiftName(now.getHours())} shift</span>
    </p>
  );
}

function NavLinks({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  return (
    <>
      {NAV.map((item) => {
        const active = item.to === "/" ? pathname === "/" : pathname === item.to || pathname.startsWith(`${item.to}/`);
        const Icon = item.icon;
        return (
          <Link
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={cn(
              "flex min-h-11 items-center gap-2 rounded-sm px-3 text-sm font-medium",
              active ? "bg-primary text-primary-fg" : "text-fg hover:bg-surface-2",
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden="true" />
            {item.label}
          </Link>
        );
      })}
    </>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [confirmRestore, setConfirmRestore] = useState(false);
  const restore = useCmms((s) => s.restoreSample);
  const openComposer = useCmms((s) => s.openComposer);

  useEffect(() => {
    void useCmms.persist.rehydrate();
  }, []);

  return (
    <div className="min-h-screen overflow-x-hidden bg-bg text-fg">
      <header className="sticky top-0 z-30 border-b border-border bg-bg">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
          <Link to="/" className="min-w-0">
            <span className="block text-lg font-semibold tracking-tight">Alderline</span>
            <span className="block text-xs text-muted">River Works · reliability desk</span>
          </Link>
          <div className="flex items-center gap-3">
            <Clock />
            <Button className="hidden sm:inline-flex" onClick={() => openComposer()}>
              New work order
            </Button>
            <Button className="sm:hidden" size="sm" onClick={() => openComposer()} aria-label="New work order">
              New
            </Button>
          </div>
        </div>
        <nav className="flex gap-2 overflow-x-auto px-4 pb-3 md:hidden" aria-label="Sections">
          <NavLinks pathname={pathname} />
        </nav>
      </header>
      <div className="mx-auto flex w-full max-w-7xl">
        <aside className="sticky top-24 hidden w-52 shrink-0 flex-col px-3 py-5 md:flex">
          <nav className="grid gap-1" aria-label="Sections">
            <NavLinks pathname={pathname} />
          </nav>
          <div className="mt-8 grid gap-2 px-1">
            <p className="text-xs text-muted">Sample mill. Changes stay in this browser.</p>
            <button type="button" className="min-h-11 text-left text-sm font-medium text-primary" onClick={() => setConfirmRestore(true)}>
              Restore sample plant
            </button>
          </div>
        </aside>
        <main className="min-w-0 flex-1 px-4 py-5 md:px-6 md:py-6">
          {children}
          <div className="mt-8 flex items-center justify-between gap-3 border-t border-border pt-4 md:hidden">
            <p className="text-xs text-muted">Sample mill. Changes stay in this browser.</p>
            <button type="button" className="min-h-11 shrink-0 text-sm font-medium text-primary" onClick={() => setConfirmRestore(true)}>
              Restore sample
            </button>
          </div>
        </main>
      </div>
      <ComposerDialog />
      <CompleteDialog />
      <Modal
        open={confirmRestore}
        onOpenChange={setConfirmRestore}
        title="Restore the sample plant?"
        description="Work orders, meter readings, and status changes you made here will be replaced with the original River Works set."
      >
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirmRestore(false)}>
            Keep my ledger
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              restore();
              setConfirmRestore(false);
            }}
          >
            Restore sample
          </Button>
        </div>
      </Modal>
      <Toaster
        position="bottom-center"
        toastOptions={{
          style: {
            background: "var(--color-primary)",
            color: "var(--color-primary-fg)",
            border: "none",
          },
        }}
      />
    </div>
  );
}
