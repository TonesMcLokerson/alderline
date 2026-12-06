import * as Dialog from "@radix-ui/react-dialog";
import type { ReactNode } from "react";

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fade-in fixed inset-0 z-40 bg-fg/40" />
        <Dialog.Content className="fade-in fixed z-50 top-16 right-4 left-4 max-h-[min(42rem,calc(100dvh-5rem))] overflow-y-auto rounded-xl border border-border bg-surface p-4 shadow-panel md:right-auto md:left-1/2 md:w-full md:max-w-lg md:-translate-x-1/2">
          <Dialog.Title className="text-lg font-semibold tracking-tight">{title}</Dialog.Title>
          {description ? <Dialog.Description className="mt-1 text-sm text-muted">{description}</Dialog.Description> : null}
          <div className="mt-4">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
