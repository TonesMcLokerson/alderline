import { Link, useRouterState } from "@tanstack/react-router";
import {
  BarChart3,
  CalendarClock,
  ClipboardList,
  Factory,
  Gauge,
  LayoutDashboard,
  Package,
  ScrollText,
  Users,
  Wrench,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Toaster } from "sonner";
import { CompleteDialog, ComposerDialog } from "@/components/cmms/dialogs";
import { SetupScreen, SignInScreen } from "@/components/cmms/sign-in";
import { can } from "@/lib/cmms/permissions";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { useCmms } from "@/lib/cmms/store";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/", label: "Board", icon: LayoutDashboard },
  { to: "/assets", label: "Assets", icon: Factory },
  { to: "/work", label: "Work", icon: Wrench },
  { to: "/dispatch", label: "Dispatch", icon: ClipboardList },
  { to: "/parts", label: "Parts", icon: Package },
  { to: "/purchasing", label: "Purchasing", icon: ScrollText },
  { to: "/schedule", label: "Schedule", icon: CalendarClock },
  { to: "/calendar", label: "Calendar", icon: CalendarClock },
  { to: "/reports", label: "Reports", icon: BarChart3 },
  { to: "/lifecycle", label: "Lifecycle", icon: Gauge },
] as const;

function shiftName(hour: number) {
  if (hour >= 6 && hour < 14) return "Days";
  if (hour >= 14 && hour < 22) return "Swing";
  return "Nights";
}

function Mark() {
  return (
    <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden="true">
      <rect width="32" height="32" rx="6" fill="#1d313d" />
      <path
        fill="#eef3f6"
        d="M16 6.2 6.6 23.2h4.1l1.6-3.5h7.4l1.6 3.5h4.1L16 6.2zm0 6.9 2.1 4.7h-4.2L16 13.1z"
      />
      <rect x="0" y="28" width="32" height="4" fill="#d4a656" />
    </svg>
  );
}

function Clock({ onRail, compact }: { onRail?: boolean; compact?: boolean }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, []);
  if (!now) {
    return (
      <span className={cn("font-mono text-sm", onRail ? "text-rail-muted" : "text-muted")}>
        River Works
      </span>
    );
  }
  const label = compact
    ? now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
    : now.toLocaleString("en-GB", {
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });
  return (
    <p className={compact ? "text-right" : undefined}>
      <time
        className={cn(
          "block font-mono text-sm tabular-nums",
          onRail || compact ? "text-rail-fg" : "text-fg",
        )}
        dateTime={now.toISOString()}
      >
        {label}
      </time>
      <span className={cn("text-xs", onRail || compact ? "text-rail-muted" : "text-muted")}>
        {shiftName(now.getHours())}
        {compact ? "" : " shift"}
      </span>
    </p>
  );
}

function NavLinks({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  return (
    <>
      {NAV.map((item) => {
        const active =
          item.to === "/"
            ? pathname === "/"
            : pathname === item.to || pathname.startsWith(`${item.to}/`);
        const Icon = item.icon;
        return (
          <Link
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-11 shrink-0 items-center gap-2.5 rounded-md px-3 text-sm font-medium focus-visible:outline-accent",
              active
                ? "bg-rail-active text-rail-fg shadow-[inset_3px_0_0_0_var(--color-accent)]"
                : "text-rail-muted hover:bg-white/10 hover:text-rail-fg",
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

const lightAction = "bg-surface text-fg hover:bg-white focus-visible:ring-offset-rail";

export function Shell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [confirmRestore, setConfirmRestore] = useState(false);
  const restore = useCmms((s) => s.restoreSample);
  const openComposer = useCmms((s) => s.openComposer);
  const ready = useCmms((s) => s.ready);
  const authReady = useCmms((s) => s.authReady);
  const needsSetup = useCmms((s) => s.needsSetup);
  const user = useCmms((s) => s.user);
  const signOut = useCmms((s) => s.signOut);
  const loadError = useCmms((s) => s.loadError);
  const importOffer = useCmms((s) => s.importOffer);
  const customized = useCmms((s) => s.customized);
  const dismissImport = useCmms((s) => s.dismissImport);
  const importBrowserCopy = useCmms((s) => s.importBrowserCopy);
  const [confirmImport, setConfirmImport] = useState(false);
  const [importError, setImportError] = useState("");

  useEffect(() => {
    return useCmms.getState().startSync();
  }, []);

  if (!authReady) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-bg px-4">
        <p className="text-sm text-muted">Loading the shared plant ledger…</p>
      </div>
    );
  }
  if (needsSetup) return <SetupScreen />;
  if (!user) return <SignInScreen />;

  const allow = (action: Parameters<typeof can>[1]) => can(user.role, action);

  return (
    <div className="min-h-dvh bg-bg text-fg lg:grid lg:grid-cols-[13.75rem_minmax(0,1fr)]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:font-medium"
      >
        Skip to content
      </a>
      <aside className="sticky top-0 z-30 hidden h-dvh flex-col overflow-y-auto bg-rail text-rail-fg print:hidden lg:flex">
        <Link to="/" className="flex items-center gap-3 px-4 pt-5 pb-4">
          <Mark />
          <span className="min-w-0">
            <span className="block text-base font-semibold tracking-tight text-rail-fg">
              Alderline
            </span>
            <span className="block text-xs text-rail-muted">River Works</span>
          </span>
        </Link>
        <nav className="grid gap-1 px-3" aria-label="Sections">
          <NavLinks pathname={pathname} />
          {allow("users") ? (
            <Link
              to="/users"
              aria-current={pathname === "/users" ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center gap-2.5 rounded-md px-3 text-sm font-medium",
                pathname === "/users"
                  ? "bg-rail-active text-rail-fg shadow-[inset_3px_0_0_0_var(--color-accent)]"
                  : "text-rail-muted hover:bg-white/10 hover:text-rail-fg",
              )}
            >
              <Users className="size-4" aria-hidden="true" />
              People
            </Link>
          ) : null}
        </nav>
        <div className="mt-auto grid gap-3 border-t border-white/10 p-4">
          <Clock onRail />
          {allow("work.create") ? (
            <Button className={cn("w-full", lightAction)} onClick={() => openComposer()}>
              New work order
            </Button>
          ) : null}
          <p className="text-xs leading-relaxed text-rail-muted">
            {user.name} · {user.role}. Shared ledger on this server.
          </p>
          <button
            type="button"
            className="min-h-11 text-left text-sm font-medium text-rail-fg"
            onClick={() => {
              void signOut();
            }}
          >
            Sign out
          </button>
          {allow("restore") ? (
            <button
              type="button"
              className="min-h-11 text-left text-sm font-medium text-accent focus-visible:outline-accent"
              onClick={() => setConfirmRestore(true)}
            >
              Restore sample plant
            </button>
          ) : null}
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 border-b border-white/10 bg-rail text-rail-fg print:hidden lg:hidden">
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <Link to="/" className="flex min-w-0 items-center gap-2.5">
              <Mark />
              <span className="min-w-0">
                <span className="block truncate text-base font-semibold tracking-tight">
                  Alderline
                </span>
                <span className="block text-xs text-rail-muted">River Works</span>
              </span>
            </Link>
            <div className="flex items-center gap-2">
              <Clock compact />
              {allow("work.create") ? (
                <Button
                  className={cn("hidden sm:inline-flex", lightAction)}
                  onClick={() => openComposer()}
                >
                  New work order
                </Button>
              ) : null}
              {allow("work.create") ? (
                <Button
                  className={cn("sm:hidden", lightAction)}
                  size="sm"
                  onClick={() => openComposer()}
                  aria-label="New work order"
                >
                  New
                </Button>
              ) : null}
            </div>
          </div>
          <nav className="flex flex-wrap gap-1 px-3 pb-3" aria-label="Sections">
            <NavLinks pathname={pathname} />
            {allow("users") ? (
              <Link
                to="/users"
                className={cn(
                  "flex min-h-11 items-center gap-2.5 rounded-md px-3 text-sm font-medium",
                  pathname === "/users" ? "bg-rail-active text-rail-fg" : "text-rail-muted",
                )}
              >
                <Users className="size-4" aria-hidden="true" />
                People
              </Link>
            ) : null}
          </nav>
        </header>
        <main
          id="main"
          tabIndex={-1}
          className="mx-auto w-full max-w-7xl px-4 py-5 outline-none md:px-6 md:py-6 lg:px-8 lg:py-7 print:max-w-none print:bg-white print:p-0"
        >
          {loadError ? (
            <p className="mb-4 text-sm text-danger" role="alert">
              {loadError}
            </p>
          ) : null}
          {importOffer ? (
            <div className="mb-4 rounded-lg border border-border bg-surface p-4 shadow-panel print:hidden">
              <h2 className="text-base font-semibold">This browser has a private copy</h2>
              <p className="mt-1 text-sm text-muted">
                Older Alderline saved the plant in this browser only. You can copy it onto the
                shared ledger once, or leave the shared plant as it is. The private copy stays in
                this browser either way.
              </p>
              {importError ? (
                <p className="mt-2 text-sm text-danger" role="alert">
                  {importError}
                </p>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  onClick={() => {
                    if (customized) {
                      setConfirmImport(true);
                      return;
                    }
                    void importBrowserCopy(false).then((message) => {
                      if (message) {
                        setImportError(message);
                        setConfirmImport(true);
                      }
                    });
                  }}
                >
                  Use this browser&apos;s copy
                </Button>
                <Button variant="secondary" onClick={dismissImport}>
                  Keep the shared plant
                </Button>
              </div>
            </div>
          ) : null}
          {ready ? (
            children
          ) : (
            <p className="text-sm text-muted">Loading the shared plant ledger…</p>
          )}
          <div className="mt-8 flex items-center justify-between gap-3 border-t border-border pt-4 print:hidden lg:hidden">
            <p className="text-xs text-muted">{user.name} · shared ledger</p>
            <div className="flex shrink-0 gap-3">
              {allow("restore") ? (
                <button
                  type="button"
                  className="min-h-11 text-sm font-medium text-primary"
                  onClick={() => setConfirmRestore(true)}
                >
                  Restore sample
                </button>
              ) : null}
              <button
                type="button"
                className="min-h-11 text-sm font-medium text-primary"
                onClick={() => {
                  void signOut();
                }}
              >
                Sign out
              </button>
            </div>
          </div>
        </main>
      </div>
      <ComposerDialog />
      <CompleteDialog />
      <Modal
        open={confirmRestore}
        onOpenChange={setConfirmRestore}
        title="Restore the sample plant?"
        description="This replaces the shared plant everyone sees — work orders, parts, purchase orders, and meter readings — with the original River Works sample."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmRestore(false)}>
              Keep my ledger
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                void restore().then(() => setConfirmRestore(false));
              }}
            >
              Restore sample
            </Button>
          </>
        }
      >
        {null}
      </Modal>
      <Modal
        open={confirmImport}
        onOpenChange={setConfirmImport}
        title="Replace the shared plant?"
        description="Everyone else using this server will see this browser's orders, parts, and purchase orders instead of what is there now."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmImport(false)}>
              Keep the shared plant
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                void importBrowserCopy(true).then((message) => {
                  if (message) setImportError(message);
                  else setConfirmImport(false);
                });
              }}
            >
              Replace it
            </Button>
          </>
        }
      >
        {null}
      </Modal>
      <Toaster
        position="bottom-center"
        toastOptions={{
          style: {
            background: "var(--color-rail)",
            color: "var(--color-rail-fg)",
            border: "1px solid color-mix(in oklab, var(--color-rail-fg) 16%, transparent)",
          },
        }}
      />
    </div>
  );
}
