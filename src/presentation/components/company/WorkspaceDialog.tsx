import { useEffect, useRef } from "react";
import type { WorkspaceDialogProps } from "../../../interfaces/common/companyWorkspace.interface";
import { CloseIcon as X } from "../../../assets/icons";
import ui from "../../../styles/workspace.module.css";
import styles from "../../../styles/workspaceDialog.module.css";

export function WorkspaceDialog({ title, description, onClose, children, footer }: WorkspaceDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return <dialog ref={ref} className={styles.dialog} aria-labelledby="workspace-dialog-title" aria-describedby={description ? "workspace-dialog-description" : undefined} onCancel={(event) => { event.preventDefault(); close.current(); }}>
    <header className={styles.header}><div><h2 id="workspace-dialog-title">{title}</h2>{description && <p id="workspace-dialog-description">{description}</p>}</div><button type="button" className={ui.iconButton} onClick={onClose} aria-label="Close dialog"><X size={18} /></button></header>
    <div className={styles.body}>{children}</div>
    {footer && <footer className={styles.footer}>{footer}</footer>}
  </dialog>;
}
