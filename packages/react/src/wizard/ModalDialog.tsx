import { useEffect, type ReactNode, type RefObject } from 'react';

interface ModalDialogProps {
  /**
   * The owner's ref to the `<dialog>`. Call `dialogRef.current?.close()` before applying a
   * result: the browser then puts focus back on the opener right away, and the dashboard can
   * move it somewhere else afterwards. It isn't named `ref` because React 18 keeps that prop
   * from function components.
   */
  dialogRef: RefObject<HTMLDialogElement | null>;
  open: boolean;
  onClose: () => void;
  /** The id of the heading that names the dialog. */
  labelledBy: string;
  children: ReactNode;
}

/**
 * A modal `<dialog>`: the browser traps focus, closes it on Escape and makes the page behind it
 * inert. The content is mounted only while it's open, so each opening starts fresh.
 */
export function ModalDialog({ dialogRef, open, onClose, labelledBy, children }: ModalDialogProps) {
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [dialogRef, open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={labelledBy}
      onClose={onClose}
      className="tl:m-auto tl:max-h-[calc(100dvh-2rem)] tl:w-[min(36rem,calc(100vw-2rem))] tl:overflow-auto tl:rounded-[var(--tl-radius,0.75rem)] tl:border tl:border-border tl:bg-popover tl:p-0 tl:text-popover-foreground tl:shadow-xl tl:backdrop:bg-black/40"
    >
      {open && children}
    </dialog>
  );
}
