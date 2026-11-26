import { useId, useState } from "react";
import { HelpIcon } from "../../../assets/icons";
import styles from "../../../styles/fieldHelp.module.css";
import type { FieldHelpProps } from "../../../interfaces/common/companyWorkspace.interface";

export function FieldHelp({ label, children }: FieldHelpProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return <span className={styles.help}>
    <button type="button" className={styles.trigger} aria-label={`Help: ${label}`} aria-expanded={open} aria-controls={id} onClick={() => setOpen((value) => !value)} onKeyDown={(event) => { if (event.key === "Escape" && open) { event.preventDefault(); event.stopPropagation(); setOpen(false); } }}><HelpIcon size={16} /></button>
    {open && <span className={styles.content} id={id} role="note">{children}</span>}
  </span>;
}
