import { ExternalLinkIcon } from "../../../assets/icons";
import ui from "../../../styles/workspace.module.css";
import styles from "../../../styles/mcpConnections.module.css";

const portal = "https://platform.openai.com/plugins";
const instructions = "https://developers.openai.com/plugins/deploy/submission";
const guidelines = "https://developers.openai.com/plugins/plugin-guidelines";

export function OpenAiSubmissionGuide() {
  return (
    <section className={styles.guide} aria-labelledby="openai-guide-title">
      <header className={styles.guideHeader}>
        <div>
          <h2 id="openai-guide-title" tabIndex={-1} className={ui.panelTitle}>
            After download: submit to OpenAI
          </h2>
          <p className={ui.description}>
            The ZIP prepares the listing. You own the submission, live testing
            and publication. Nothing is sent to OpenAI when you download it.
          </p>
        </div>
        <a className={ui.button} href={portal} target="_blank" rel="noreferrer">
          Open submission portal <ExternalLinkIcon size={14} />
        </a>
      </header>
      {/* <div className={styles.guideBody}>
      <p>Start with OpenAI’s <a href={guidelines} target="_blank" rel="noreferrer">public submission guidelines</a> and <a href={instructions} target="_blank" rel="noreferrer">submission instructions</a>. Describe real capabilities, disclose how you use data, request only the access you need, and use names and assets you have permission to publish.</p>
      <ol className={styles.guideSteps}>
        <li><h3>Choose the publisher</h3><p>Sign in to the <a href={portal} target="_blank" rel="noreferrer">OpenAI Platform</a> as an organization owner or a member with <strong>Apps Management Write</strong> permission. Select the organization and project that should own the plugin. Complete the required organization and individual or business identity verification. The package author must exactly match the verified publisher identity you select, not necessarily the product name.</p></li>
        <li><h3>Start with the MCP URL</h3><p>Select <strong>Upload new or existing plugin</strong>, your verified developer identity, then <strong>With MCP</strong>. Choose <strong>Upload plugin</strong> and supply the submission ZIP. Compare the imported listing, category, logo, public links and MCP URL with your release. A draft may omit fields. Open the privacy, terms and support pages yourself; a syntactically valid link does not prove it works or belongs to you.</p></li>
        <li><h3>Prove domain control</h3><p>Under <strong>MCPs</strong>, select your server and choose <strong>Connect</strong>. Use the exact challenge base host OpenAI offers: the MCP host or an eligible parent. Serve only the exact plain-text token from the portal at <code>https://{'<challenge-base-host>'}/.well-known/openai-apps-challenge</code>, then choose <strong>Verify Domain</strong>. A company slug on a shared hostname does not give you control of that path. Coordinate with the host operator or use a domain you control; never replace another submission’s token.</p></li>
        <li><h3>Connect, scan and test the live tools</h3><p>Connect the actual endpoint in the portal and run its tool scan. Check the discovered names, input schemas and annotations: <code>readOnlyHint</code>, <code>destructiveHint</code> and <code>openWorldHint</code> must describe each tool’s actual behavior. Try real calls with safe test data, including failure paths; a tool list alone is not a runtime test. For OAuth or mixed access, test sign-in, consent and permissions. For public access, confirm which calls work without sign-in.</p></li>
        <li><h3>Prepare the review evidence</h3><p>Run exactly <strong>five positive</strong> cases for successful tool workflows and <strong>three negative</strong> cases for out-of-scope or ambiguous requests. Record the prompt, expected tool or safe response (including clarification or fallback), and the observed outcome. <code>REVIEW_CASES.md</code> contains suggestions only, not executed tests. Under <strong>Metadata &amp; Skills → Review information → Review details</strong>, check the demo video of the real workflow and your release notes. Use a reviewer-accessible video link. Both fields can import from the ZIP; re-upload a corrected ZIP for package-managed fields.</p></li>
        <li><h3>Submit for review, then publish</h3><p>If access is needed, provide dedicated, least-privilege review credentials only in OpenAI’s secure portal fields. Never put them in the ZIP, notes, video or cases. Review the scan and entered details, then choose <strong>Submit for review</strong>. Address any feedback. Once OpenAI approves the submission, return to the portal and choose <strong>Publish plugin</strong>; downloading or receiving approval does not publish it for you.</p></li>
      </ol>
    </div> */}
    </section>
  );
}
