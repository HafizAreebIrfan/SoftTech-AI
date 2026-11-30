import { useEffect, useRef, useState } from "react";
import { DownloadIcon, FileArchiveIcon } from "../../../assets/icons";
import type {
  OpenAiCategory,
  OpenAiExportMode,
  OpenAiPackagePreview,
} from "../../../adapters/api/integrationApiAdapter";
import type {
  ExportFieldProps,
  OpenAiDownloadReceipt,
  OpenAiPackagePanelProps,
} from "../../../interfaces/mcp/mcpConnections.interface";
import type {
  OpenAiFormField,
  OpenAiFormValues,
  OpenAiTextFieldKey,
} from "../../../types/mcpConnections.types";
import { FieldHelp } from "../common/FieldHelp";
import { WorkspaceDialog } from "../company/WorkspaceDialog";
import { OPENAI_FIELD_HELP } from "./openAiFieldHelp";
import {
  affectsPublishingRights,
  checkLogoHeader,
  fieldId,
  fieldLabels,
  fieldLimit,
  logoHint,
  packagePayload,
  publicLinks,
  requiredForSubmission,
  submissionBlockers,
  validatePackageForm,
} from "./openAiPackageForm";
import { OpenAiSubmissionGuide } from "./OpenAiSubmissionGuide";
import ui from "../../../styles/workspace.module.css";
import styles from "../../../styles/mcpConnections.module.css";

function ExportField({
  field,
  value,
  limit,
  required,
  error,
  placeholder,
  onChange,
  onBlur,
}: ExportFieldProps) {
  const id = fieldId(field);
  const description = [
    id + "-count",
    field === "developerName" && id + "-hint",
    error && id + "-error",
  ]
    .filter(Boolean)
    .join(" ");
  const props = {
    id,
    name: field,
    value,
    required,
    maxLength: limit,
    placeholder,
    onBlur,
    "aria-invalid": !!error,
    "aria-describedby": description,
  };
  return (
    <div className={ui.field}>
      <div className={styles.fieldHeading}>
        <label className={ui.label} htmlFor={id}>
          {fieldLabels[field]}
        </label>
        <FieldHelp label={fieldLabels[field]}>
          {OPENAI_FIELD_HELP[field]}
        </FieldHelp>
        <span className={styles.counter} id={id + "-count"}>
          {value.length} / {limit}
          <span className={ui.visuallyHidden}> characters</span>
        </span>
      </div>
      {field === "longDescription" || field === "releaseNotes" ? (
        <textarea
          {...props}
          rows={field === "longDescription" ? 4 : 3}
          className={ui.textarea}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          {...props}
          className={ui.input}
          type={
            field.endsWith("URL") || field === "demoRecordingUrl"
              ? "url"
              : "text"
          }
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {/* {field === "developerName" && (
        <p id={id + "-hint"} className={ui.help}>
          The workspace name is an editable suggestion, not a verified identity.
          Enter the exact publisher name you will select in OpenAI; it becomes
          the package author.
        </p>
      )} */}
      {error && (
        <p id={id + "-error"} className={styles.fieldError}>
          {error}
        </p>
      )}
    </div>
  );
}

function Configuration({
  preview,
  status,
  onRetry,
}: {
  preview?: OpenAiPackagePreview;
  status: OpenAiPackagePanelProps["previewStatus"];
  onRetry: () => void;
}) {
  if (status === "pending")
    return (
      <p role="status" className={ui.help}>
        Loading the package configuration…
      </p>
    );
  if (status === "error" || !preview)
    return (
      <div className={styles.configIssue}>
        <p className={ui.notice}>
          The package configuration is unavailable. Retry before downloading
          either ZIP.
        </p>
        <button type="button" className={ui.button} onClick={onRetry}>
          Retry package configuration
        </button>
      </div>
    );
  const auth = preview.authStatus;
  const access =
    auth.status !== "deployment_configured" ? undefined : auth.type;
  // const label =
  //   access === "none"
  //     ? "Public (no MCP sign-in)"
  //     : access === "oauth"
  //       ? "OAuth sign-in"
  //       : access === "mixed"
  //         ? "Mixed (public and OAuth tools)"
  //         : "Unresolved";
  const blockers = submissionBlockers(preview);
  return (
    <div className={styles.configInfo}>
      {/* <div>
        <strong>Declared MCP access:</strong> {label}.
      </div> */}
      {/* {(auth.source || auth.clientMode || auth.warnings.length > 0) && (
        <details className={styles.configDetails}>
          <summary>Configuration details</summary>
          {auth.source && <p>Source: {auth.source.replaceAll("_", " ")}</p>}
          {access && access !== "none" && auth.clientMode && (
            <p>OAuth client mode: {auth.clientMode}</p>
          )}
          {auth.warnings.length > 0 && (
            <ul>
              {auth.warnings.map(({ code, message }) => (
                <li key={code}>{message}</li>
              ))}
            </ul>
          )}
        </details>
      )} */}
      {blockers.length > 0 && (
        <div className={ui.notice}>
          {blockers.map((reason) => (
            <p key={reason}>{reason}</p>
          ))}
          <p>You can still save an incomplete draft.</p>
        </div>
      )}
    </div>
  );
}

function PackageDialog({
  companyName,
  listingSuggestions,
  preview,
  previewStatus,
  onRetry,
  onDownload,
  open,
  onClose,
  onDownloaded,
}: OpenAiPackagePanelProps & {
  open: boolean;
  onClose: () => void;
  onDownloaded: (receipt: OpenAiDownloadReceipt) => void;
}) {
  const [values, setValues] = useState<OpenAiFormValues>(() => ({
    developerName: companyName,
    version: "0.1.0",
  }));
  const [touched, setTouched] = useState<
    Partial<Record<OpenAiFormField, boolean>>
  >({});
  const [attempt, setAttempt] = useState<OpenAiExportMode>();
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [downloadMode, setDownloadMode] = useState<OpenAiExportMode>();
  const [serverError, setServerError] = useState("");
  const [logoName, setLogoName] = useState("");
  const [logoError, setLogoError] = useState("");
  const [readingLogo, setReadingLogo] = useState(false);
  const summary = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const logoReader = useRef<FileReader | null>(null);
  const downloadRequest = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      downloadRequest.current?.abort();
      const reader = logoReader.current;
      logoReader.current = null;
      reader?.abort();
    },
    [],
  );
  useEffect(() => {
    if (failedAttempts) summary.current?.focus();
  }, [failedAttempts]);
  useEffect(() => {
    setValues((previous) =>
      previous.publishingRightsConfirmed
        ? { ...previous, publishingRightsConfirmed: false }
        : previous,
    );
  }, [preview?.mcpUrl]);

  function edit<K extends OpenAiFormField>(
    field: K,
    value: OpenAiFormValues[K],
  ) {
    setValues((previous) => ({
      ...previous,
      ...(affectsPublishingRights(field)
        ? { publishingRightsConfirmed: false }
        : {}),
      [field]: value,
    }));
    setServerError("");
  }
  function stopReading() {
    const reader = logoReader.current;
    logoReader.current = null;
    reader?.abort();
    setReadingLogo(false);
  }
  function selectLogo(file?: File) {
    stopReading();
    edit("logoPng", undefined);
    setLogoName(file?.name || "");
    setLogoError("");
    if (!file) {
      if (fileInput.current) fileInput.current.value = "";
      return;
    }
    if (
      file.type !== "image/png" ||
      file.size === 0 ||
      file.size > 1024 * 1024
    ) {
      setLogoError(logoHint);
      return;
    }
    const reader = new FileReader();
    logoReader.current = reader;
    setReadingLogo(true);
    reader.onload = () => {
      if (logoReader.current !== reader) return;
      logoReader.current = null;
      setReadingLogo(false);
      const result = reader.result;
      if (typeof result === "string" && checkLogoHeader(result))
        edit("logoPng", result);
      else
        setLogoError(
          "This file does not have the required square PNG dimensions or header. " +
            logoHint,
        );
    };
    reader.onerror = () => {
      if (logoReader.current !== reader) return;
      logoReader.current = null;
      setReadingLogo(false);
      setLogoError(
        "Could not read the PNG. Select it again or remove it to save a draft.",
      );
    };
    reader.readAsDataURL(file);
  }
  function close() {
    downloadRequest.current?.abort();
    downloadRequest.current = null;
    setDownloadMode(undefined);
    if (logoReader.current) selectLogo();
    setAttempt(undefined);
    setTouched({});
    setServerError("");
    onClose();
  }
  if (!open) return null;

  const unavailable = previewStatus !== "success" || !preview;
  const blocked = unavailable || submissionBlockers(preview).length > 0;
  const busy = !!downloadMode;
  const errors = validatePackageForm(
    values,
    attempt || "submission",
    preview,
    logoError,
  );
  const errorKeys = Object.keys(errors) as OpenAiFormField[];
  function errorFor(field: OpenAiFormField) {
    const value = values[field];
    const oversized =
      typeof value === "string" &&
      field !== "logoPng" &&
      field !== "category" &&
      value.length > fieldLimit(field as OpenAiTextFieldKey, preview);
    return attempt ||
      touched[field] ||
      oversized ||
      (field === "logoPng" && logoError)
      ? errors[field]
      : undefined;
  }
  function textField(field: OpenAiTextFieldKey, placeholder?: string) {
    return (
      <ExportField
        key={field}
        field={field}
        value={values[field] || ""}
        limit={fieldLimit(field, preview)}
        required={requiredForSubmission(field)}
        placeholder={placeholder}
        error={errorFor(field)}
        onChange={(value) => edit(field, value)}
        onBlur={() =>
          setTouched((previous) => ({ ...previous, [field]: true }))
        }
      />
    );
  }
  async function download(mode: OpenAiExportMode) {
    if (
      downloadRequest.current ||
      logoReader.current ||
      unavailable ||
      (mode === "submission" && blocked)
    )
      return;
    setAttempt(mode);
    setServerError("");
    if (
      Object.keys(validatePackageForm(values, mode, preview, logoError)).length
    ) {
      setFailedAttempts((count) => count + 1);
      return;
    }
    const controller = new AbortController();
    downloadRequest.current = controller;
    setDownloadMode(mode);
    try {
      const filename = await onDownload(
        packagePayload(values, mode),
        controller.signal,
      );
      if (!controller.signal.aborted) {
        setAttempt(undefined);
        setTouched({});
        onDownloaded({ mode, filename });
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setServerError(
          error instanceof Error
            ? error.message
            : "Could not generate the ZIP. Please try again.",
        );
        setFailedAttempts((count) => count + 1);
      }
    } finally {
      if (downloadRequest.current === controller) {
        downloadRequest.current = null;
        setDownloadMode(undefined);
      }
    }
  }

  return (
    <WorkspaceDialog
      title="Prepare an OpenAI submission ZIP"
      description="Enter the public listing for your product. You can save an incomplete draft instead. Neither download submits anything to OpenAI."
      onClose={close}
      footer={
        <>
          <button
            className={ui.button}
            type="button"
            disabled={busy || readingLogo || unavailable}
            aria-describedby={unavailable ? "openai-export-gate" : undefined}
            onClick={() => download("draft")}
          >
            {downloadMode === "draft"
              ? "Preparing draft…"
              : "Save incomplete draft ZIP"}
          </button>
          <button
            className={ui.primary}
            type="submit"
            form="openai-package-form"
            disabled={busy || readingLogo || blocked}
            aria-describedby={blocked ? "openai-export-gate" : undefined}
          >
            <DownloadIcon size={15} />
            {downloadMode === "submission"
              ? "Preparing submission…"
              : "Download submission ZIP"}
          </button>
        </>
      }
    >
      <form
        id="openai-package-form"
        className={ui.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void download("submission");
        }}
      >
        <div id="openai-export-gate">
          <Configuration
            preview={preview}
            status={previewStatus}
            onRetry={onRetry}
          />
        </div>
        {(serverError || (attempt && errorKeys.length > 0)) && (
          <div
            className={`${ui.error} ${styles.errorSummary}`}
            ref={summary}
            role="alert"
            tabIndex={-1}
          >
            {serverError || (
              <>
                <strong>
                  Check these fields before downloading the {attempt} ZIP.
                </strong>
                <ul>
                  {errorKeys.map((field) => (
                    <li key={field}>
                      <a
                        href={`#${fieldId(field)}`}
                        onClick={(event) => {
                          event.preventDefault();
                          document.getElementById(fieldId(field))?.focus();
                        }}
                      >
                        {fieldLabels[field]}: {errors[field]}
                      </a>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
        <fieldset className={styles.formFields} disabled={busy}>
          <legend className={ui.visuallyHidden}>Submission details</legend>
          <section
            className={styles.formSection}
            aria-labelledby="public-listing-title"
          >
            <h3 id="public-listing-title">Public listing</h3>
            <p className={ui.help}>
              Required for submission. Product details and publisher identity
              are separate.
            </p>
            <div className={ui.gridTwo}>
              {textField("displayName")}
              {textField("developerName")}
            </div>
            {listingSuggestions &&
              ((!values.shortDescription?.trim() &&
                listingSuggestions.shortDescription) ||
                (!values.longDescription?.trim() &&
                  listingSuggestions.longDescription)) && (
                <div className={ui.actions}>
                  <button
                    type="button"
                    className={ui.button}
                    onClick={() =>
                      setValues((current) => ({
                        ...current,
                        shortDescription: current.shortDescription?.trim()
                          ? current.shortDescription
                          : listingSuggestions.shortDescription,
                        longDescription: current.longDescription?.trim()
                          ? current.longDescription
                          : listingSuggestions.longDescription,
                      }))
                    }
                  >
                    Suggest descriptions
                  </button>
                  <span className={ui.help}>
                    Uses registered tool names. Only empty fields are filled;
                    review the wording before export.
                  </span>
                </div>
              )}
            {textField("shortDescription")}
            {textField("longDescription")}
            <div className={ui.field}>
              <div className={styles.fieldHeading}>
                <label className={ui.label} htmlFor={fieldId("category")}>
                  Category
                </label>
                <FieldHelp label="Category">
                  {OPENAI_FIELD_HELP.category}
                </FieldHelp>
              </div>
              <select
                id={fieldId("category")}
                name="category"
                className={ui.select}
                required
                value={values.category || ""}
                aria-invalid={!!errorFor("category")}
                aria-describedby={
                  errorFor("category") ? "category-error" : undefined
                }
                onChange={(event) =>
                  edit(
                    "category",
                    (event.target.value as OpenAiCategory) || undefined,
                  )
                }
                onBlur={() =>
                  setTouched((previous) => ({ ...previous, category: true }))
                }
              >
                <option value="">Choose a category</option>
                {preview?.requirements.categories.map((category) => (
                  <option key={category}>{category}</option>
                ))}
              </select>
              {errorFor("category") && (
                <p id="category-error" className={styles.fieldError}>
                  {errors.category}
                </p>
              )}
            </div>
          </section>
          <section
            className={styles.formSection}
            aria-labelledby="listing-links-title"
          >
            <h3 id="listing-links-title">Public links and logo</h3>
            <p className={ui.help}>
              All four links and one logo are required for submission. Use your
              own approved public pages, without credentials, query strings or
              fragments.
            </p>
            <div className={ui.gridTwo}>
              {publicLinks.map((key) => textField(key, "https://"))}
            </div>
            <div className={ui.field}>
              <div className={styles.fieldHeading}>
                <label className={ui.label} htmlFor={fieldId("logoPng")}>
                  Logo PNG
                </label>
                <FieldHelp label="Logo PNG">
                  {OPENAI_FIELD_HELP.logoPng}
                </FieldHelp>
              </div>
              <input
                ref={fileInput}
                id={fieldId("logoPng")}
                name="logoPng"
                type="file"
                accept="image/png"
                aria-required="true"
                aria-invalid={!!errorFor("logoPng")}
                aria-describedby={`openai-logo-hint${errorFor("logoPng") ? " openai-logo-error" : ""}`}
                className={styles.fileInput}
                onChange={(event) => selectLogo(event.target.files?.[0])}
              />
              <p id="openai-logo-hint" className={ui.help}>
                {logoHint} The exporter validates the image before download.
              </p>
              {logoName && (
                <div className={styles.logoSelection}>
                  <span role="status">
                    {readingLogo
                      ? "Reading"
                      : values.logoPng
                        ? "Selected"
                        : "Not accepted"}
                    : {logoName}
                  </span>
                  <button
                    type="button"
                    className={ui.button}
                    onClick={() => selectLogo()}
                  >
                    Remove logo
                  </button>
                </div>
              )}
              {errorFor("logoPng") && (
                <p
                  id="openai-logo-error"
                  className={styles.fieldError}
                  role="alert"
                >
                  {errors.logoPng}
                </p>
              )}
            </div>
          </section>
          <section
            className={styles.formSection}
            aria-labelledby="package-identity-title"
          >
            <h3 id="package-identity-title">
              Package and review details <span>(optional)</span>
            </h3>
            <p className={ui.help}>
              Leave the package name blank to use the registered identifier. You
              can supply a demo recording and release notes now for import or
              add them in the portal.
            </p>
            <div className={ui.gridTwo}>
              {textField("name", preview?.packageName)}
              {textField("version", "0.1.0")}
            </div>
            {textField("demoRecordingUrl", "https://")}
            {textField("releaseNotes")}
          </section>
          <div className={styles.formSection}>
            <div className={styles.attestation}>
              <input
                id={fieldId("publishingRightsConfirmed")}
                name="publishingRightsConfirmed"
                type="checkbox"
                required
                checked={!!values.publishingRightsConfirmed}
                aria-invalid={!!errorFor("publishingRightsConfirmed")}
                aria-describedby={`rights-hint${errorFor("publishingRightsConfirmed") ? " rights-error" : ""}`}
                onChange={(event) =>
                  edit("publishingRightsConfirmed", event.target.checked)
                }
              />
              <label htmlFor={fieldId("publishingRightsConfirmed")}>
                I am authorized to publish under this identity and use these
                links and logo.
              </label>
              <FieldHelp label="Publishing rights">
                {OPENAI_FIELD_HELP.publishingRightsConfirmed}
              </FieldHelp>
            </div>
            <p id="rights-hint" className={ui.help}>
              Required for a submission ZIP only. This is your confirmation, not
              OpenAI identity verification or approval.
            </p>
            {errorFor("publishingRightsConfirmed") && (
              <p id="rights-error" className={styles.fieldError}>
                {errors.publishingRightsConfirmed}
              </p>
            )}
          </div>
        </fieldset>
      </form>
    </WorkspaceDialog>
  );
}

function CompanyPackagePanel(props: OpenAiPackagePanelProps) {
  const [open, setOpen] = useState(false);
  const [receipt, setReceipt] = useState<OpenAiDownloadReceipt>();
  const receiptRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (receipt) receiptRef.current?.focus();
  }, [receipt]);
  return (
    <>
      <section
        className={styles.exportPanel}
        aria-labelledby="openai-package-title"
      >
        <header className={styles.exportRow}>
          <span className={styles.exportIcon}>
            <FileArchiveIcon size={22} />
          </span>
          <div>
            <h2 className={ui.panelTitle} id="openai-package-title">
              OpenAI submission package
            </h2>
            <p className={ui.description}>
              Prepare a reusable ZIP for your product under your own publisher
              identity. Private client connections stay separate.
            </p>
          </div>
          <button
            className={ui.primary}
            type="button"
            onClick={() => setOpen(true)}
          >
            <DownloadIcon size={15} />
            Prepare OpenAI ZIP
          </button>
        </header>
        <dl className={styles.responsibilities}>
          <div>
            <dt>What the exporter generates</dt>
            <dd>
              <code>plugin.json</code> and <code>mcp.json</code> for your
              listing and registered MCP endpoint, <code>README.md</code>,{" "}
              <code>SUBMISSION_GUIDE.md</code>, <code>REVIEW_CASES.md</code>{" "}
              (suggestions only) and <code>validation-report.json</code>. A
              supplied logo is included as <code>assets/logo.png</code>. No
              credentials or backend source are included.
            </dd>
          </div>
          <div>
            <dt>What you provide and verify</dt>
            <dd>
              Your product details, exact publisher identity, public pages and
              owned logo. You verify domain control, connect and test the tools,
              provide review evidence, and submit in OpenAI. Listing and package
              checks do not establish runtime behavior, portal acceptance or
              approval.
            </dd>
          </div>
        </dl>
        <Configuration
          preview={props.preview}
          status={props.previewStatus}
          onRetry={props.onRetry}
        />
        {receipt && (
          <div
            className={styles.receipt}
            role="status"
            tabIndex={-1}
            ref={receiptRef}
          >
            <strong>
              {receipt.mode === "draft" ? "Draft ZIP" : "Submission ZIP"}{" "}
              download started: {receipt.filename}
            </strong>
            <p>
              {receipt.mode === "draft"
                ? "A draft can be incomplete. Return to the form to finish the listing."
                : "Nothing has been submitted. Review the files, then continue in OpenAI."}{" "}
              Open <code>validation-report.json</code> for listing and package
              checks, including differences between OpenAI’s format and the
              portable schema.{" "}
              <a href="#openai-guide-title">Follow the submission guide</a>.
            </p>
          </div>
        )}
      </section>
      <OpenAiSubmissionGuide />
      <PackageDialog
        {...props}
        open={open}
        onClose={() => setOpen(false)}
        onDownloaded={(result) => {
          setReceipt(result);
          setOpen(false);
        }}
      />
    </>
  );
}

export function OpenAiPackagePanel(props: OpenAiPackagePanelProps) {
  // All form values, acknowledgements, file readers and in-flight requests belong to exactly one company.
  return <CompanyPackagePanel key={props.companyId} {...props} />;
}
