"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";

import { Icon } from "@/components/ui/Icon";

import styles from "./dashboard.module.css";

export function DetailDialog({ title, children, trigger, closeHref }: {
  title: string; children: ReactNode; trigger?: ReactNode; closeHref?: Route;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const router = useRouter();

  useEffect(() => {
    if (closeHref && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [closeHref]);

  return <>
    {trigger && <button type="button" className={styles.dialogTrigger} aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>{trigger}</button>}
    <dialog ref={dialog} className={styles.dialog} aria-labelledby={id}
      onClose={() => { if (closeHref) router.replace(closeHref, { scroll: false }); }}>
      <div className={styles.dialogHeading}>
        <h2 id={id}>{title}</h2>
        <form method="dialog">
          <button className={styles.button} aria-label="Fechar detalhamento"><Icon name="close" size={19} /></button>
        </form>
      </div>
      <div className={styles.dialogContent}>{children}</div>
    </dialog>
  </>;
}
