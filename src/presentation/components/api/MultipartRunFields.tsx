import { useId } from "react";
import type { MultipartRunFieldsProps } from "../../../interfaces/common/multipartRun.interface";
import { formatUploadLimit, readMultipartRunFields } from "../../../utils/mcp/multipartRun";
import ui from "../../../styles/workspace.module.css";
import styles from "../../../styles/multipartRun.module.css";

export function MultipartRunFields({ tool, args, files, onArgsChange, onFilesChange, disabled }: MultipartRunFieldsProps) {
  const id = useId();
  const fields = readMultipartRunFields(tool);
  if (!fields) return <p role="alert" className={styles.error}>The saved upload fields could not be verified.</p>;
  if (!fields.length) return <p className={ui.help}>This action does not need any additional inputs.</p>;
  return <fieldset className={styles.fields} disabled={disabled}>
    <legend>Request inputs</legend>
    {fields.map(({ name, required, description, maxBytes }, index) => {
      const inputId = `${id}-${index}`;
      const file = files.get(name);
      const tooLarge = maxBytes !== undefined && file && file.size > maxBytes;
      return <div key={name} className={styles.field}>
        <label htmlFor={inputId}>{name} <span className={ui.help}>{required ? "Required" : "Optional"}</span></label>
        {maxBytes === undefined ? <input id={inputId} className={ui.input} aria-describedby={description ? `${inputId}-help` : undefined} aria-required={required}
          value={Object.hasOwn(args, name) ? args[name] : ""} maxLength={16_000} onChange={(event) => {
            const next = { ...args, [name]: event.target.value };
            if (!event.target.value) delete next[name];
            onArgsChange(next);
          }} /> : <input id={inputId} className={`${ui.input} ${styles.fileInput}`} type="file" aria-describedby={`${inputId}-help`} aria-required={required}
            aria-invalid={!!tooLarge} onChange={(event) => {
              const next = new Map(files);
              const selected = event.target.files?.[0];
              if (selected) next.set(name, selected); else next.delete(name);
              onFilesChange(next);
            }} />}
        {(maxBytes !== undefined || description) && <p id={`${inputId}-help`} className={tooLarge ? styles.error : ui.help} role={tooLarge ? "alert" : undefined}>
          {maxBytes === undefined ? description : tooLarge ? `Choose a smaller file. The limit is ${formatUploadLimit(maxBytes)}.` : `One file, up to ${formatUploadLimit(maxBytes)}.`}
        </p>}
        {maxBytes !== undefined && file && <button type="button" className={ui.button} onClick={() => {
          const element = document.getElementById(inputId) as HTMLInputElement | null;
          if (element) element.value = "";
          const next = new Map(files);
          next.delete(name);
          onFilesChange(next);
        }}>Remove file<span className={ui.visuallyHidden}> for {name}</span></button>}
      </div>;
    })}
  </fieldset>;
}
