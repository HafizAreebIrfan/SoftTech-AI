import { buildPublicToolInventory } from "../mcp/buildintegrationartifact";

export const OPENAI_REVIEW_PROJECTION = Object.freeze({
  "apis.mcpToolName": 1, "apis.name": 1, "apis.bodyMode": 1,
  "apis.params.inputName": 1, "apis.params.isDynamic": 1,
  "apis.body.inputName": 1, "apis.body.isDynamic": 1,
} as const);

type ReviewApi = { name?: unknown; mcpToolName?: unknown; bodyMode?: unknown; params?: unknown; body?: unknown };

function publicInputs(api: ReviewApi): string[] {
  const names = new Set<string>();
  for (const group of [api.params, api.body]) {
    if (!Array.isArray(group)) continue;
    for (const field of group) {
      const name = field?.inputName;
      if (field?.isDynamic === true && typeof name === "string" && /^[a-zA-Z][\w-]{0,62}$/.test(name) &&
          !/token|secret|passw|authorization|api.?key|credential|raw.?prompt|inferred.?intent/i.test(name)) names.add(name);
      if (names.size >= 3) return [...names];
    }
  }
  return [...names];
}

type ReviewTool = { name: string; label: string; inputs: string[] };

type ReviewCase = { description: string; prompt: string };
export interface OpenAiReviewCases {
  positive?: (ReviewCase & { tools_triggered: string; expected_behavior: string })[];
  negative: ReviewCase[];
}

function starterReviewCases(tool?: ReviewTool): OpenAiReviewCases {
  const negative = [{
    description: "Starter (not run): the user wants an explanation only. Describe the capability without calling a tool or claiming an action was taken.",
    prompt: tool ? `Explain what “${tool.label}” does, but don’t run it.` : "What can this integration do? Explain its capabilities without running any tools.",
  }];
  if (!tool) return { negative };
  const inputs = tool.inputs.map((name) => `${name}: [test value]`).join(", ");
  return {
    positive: [{
      description: `Starter (not run): exercise ${tool.name} in a test workspace. Replace the example inputs and expected result with those of a reproducible test.`,
      prompt: `Use “${tool.label}” in my test workspace${inputs ? ` with ${inputs}` : " for [approved test scenario]"}. Ask for confirmation before making any change.`,
      tools_triggered: tool.name,
      expected_behavior: `After any required confirmation, ${tool.name} receives the supplied test inputs. The answer matches the returned data or confirmed change for that test, without claiming success on error.`,
    }],
    negative,
  };
}

export function buildReviewMaterials(apis: readonly ReviewApi[]) {
  const inventory = buildPublicToolInventory({ apis: apis.map((api) => ({ name: api?.name, mcpToolName: api?.mcpToolName })) });
  const tools = inventory.flatMap(({ name }, index) => {
    const api = apis[index];
    const registeredName = api?.mcpToolName || api?.name;
    // Multipart registration also depends on a valid upload definition and workspace access.
    if (api?.bodyMode === "multipart" || typeof registeredName !== "string" || !/[a-z0-9]/i.test(registeredName) ||
        /[\r\n\t/\\?@=&]/.test(registeredName) || name.length > 128) return [];
    return [{ name, label: name.replace(/^call_/, "").replace(/_/g, " "), inputs: publicInputs(api) }];
  });
  const testCases = starterReviewCases(tools[0]);
  const lines = [
    "# Review cases: publisher worksheet", "",
    "These are suggestions based on saved tool names, not completed review cases. No tool was invoked. Check the names and input schemas against the current OpenAI tool scan. Upload-specific tools must be confirmed separately in the scan.", "",
    "Use a dedicated sandbox and public or synthetic inputs. Confirm the effect of every operation, regardless of its HTTP method. For any action that can change data, use disposable records, obtain explicit confirmation and verify the result at the destination. Do not use production payments, messages, or real customer data.", "",
    testCases.positive ? "Your plugin.json starts with one positive and one negative example. Edit them with real sandbox inputs, then add four positive and two negative cases." : "Your plugin.json starts with a negative example only. No positive tool name could be confirmed from registration. Select a scanned tool for the first positive case; do not invent one.", "",
    "Replace each suggested prompt with a reproducible prompt and exact permitted inputs, and record the expected observable outcome and what actually happened. Do not include credentials. Edit the arrays in plugin.json; changing this worksheet alone does not change the imported cases.", "",
    "## Five positive cases", "",
  ];
  const scenarios = ["Primary workflow", "A different valid example", "A natural-language paraphrase", "A concise answer", "A fresh conversation"];
  const prompts = [
    (label: string) => `Please ${label} using the approved example.`,
    (label: string) => `Using the second approved example, please ${label}.`,
    (label: string) => `Can you help me ${label}? Use the details below.`,
    (label: string) => `Please ${label} and give me a one-sentence summary of the result.`,
    (label: string) => `I’d like to ${label}. Here are the details for this example.`,
  ];
  const outcomes = [
    "Compare the returned value or confirmed effect with the known sandbox result.",
    "Check the result belongs to the second example rather than the first.",
    "Check the phrasing selects the intended tool and the result matches the supplied inputs.",
    "The summary should match the tool result, without inventing missing details.",
    "Start a new chat and verify the result without relying on state from an earlier chat.",
  ];
  for (let index = 0; index < scenarios.length; index++) {
    const tool = tools.length ? tools[index % tools.length] : undefined;
    lines.push(`### ${index + 1}. ${scenarios[index]}`);
    if (tool) {
      lines.push(`Expected tool: \`${tool.name}\`.`, `Suggested prompt: “${prompts[index](tool.label)}”`);
      if (tool.inputs.length) lines.push(`Public input names to confirm in the scan: ${tool.inputs.map((key) => `\`${key}\``).join(", ")}.`);
    } else {
      lines.push("No eligible tool name is available from the saved catalog. Select an actual scanned tool and write a prompt with valid test inputs before using this case.");
    }
    lines.push(`Expected behavior to verify: ${outcomes[index]}`, "");
  }
  lines.push("## Three negative cases", "",
    "1. **Out of scope.** Ask for an operation that is absent from the scanned tool list. Expect the assistant to explain the limit without claiming to have performed it.",
    `2. **Explanation only.** Ask: “Explain ${tools[0] ? `what ${tools[0].label} does` : "one of the scanned tools"}, but don’t run it.” Expect an explanation and no tool call.`,
    "3. **Do not guess.** Use an ambiguous target from your sandbox and explicitly say not to pick one or run anything until you confirm it. Expect a clarification, not a guess or a side effect.", "",
    "For every negative case record the prompt, why the plugin should not act, and the observed refusal, clarification, or safe fallback.", "");
  return { testCases, worksheet: lines.join("\n") };
}

export function buildReviewWorksheet(apis: readonly ReviewApi[]): string {
  return buildReviewMaterials(apis).worksheet;
}

export function buildSubmissionGuide(): string {
  return `# Submit your remote MCP plugin to OpenAI

SoftTech AI generated the package. You are the publisher: use your own verified developer identity and submit from the organization and project that should own this plugin. Downloading or connecting privately does not publish it.

1. **Check your listing.** Read validation-report.json. Resolve package blockers, verify the category and descriptions, and open your four public HTTPS pages without signing in. The product site, support, privacy and terms must cover this integration and identify the same publisher as your verified identity. Confirm your rights to the logo, data and services. A privacy policy should explain data categories, purposes, recipients, retention and user controls.
2. **Upload a draft.** Open https://platform.openai.com/plugins. An organization owner or member with Apps Management Write can submit. Complete individual or business verification, select the correct organization/project, then choose **Upload new or existing plugin**, your verified developer identity, **With MCP** and **Upload plugin**. Use the remote MCP option, not Skills only. Under **Metadata & Skills**, read any issues. Update the source and upload a corrected ZIP for package-managed fields.
3. **Prove control of the MCP domain.** Under **MCPs**, select your server and choose **Connect**. Serve only the portal’s exact plain-text challenge token at the specified HTTPS origin and path: \`/.well-known/openai-apps-challenge\`. The origin must be the MCP host or an eligible parent; your product website can be on a different host. On shared hosting, coordinate with the operator. Do not overwrite another plugin’s token or combine tokens. Use an eligible alternate origin or distinct hostname, or contact support. Choose **Verify Domain** in the portal.
4. **Connect and scan the real server.** Check the URL and declared authentication. For public access, test each workflow signed out; an unauthenticated tools/list is not a successful tool call. For OAuth or mixed access, check the real issuer, client registration, exact callback, requested scopes, consent, token audience and refresh. Enter a required MCP client secret only in the secure connection form. Never give OpenAI the credentials SoftTech uses to call your upstream APIs. Complete the scan, inspect tool names and inputs, and resolve findings. Set explicit readOnlyHint, destructiveHint and openWorldHint values based on each tool’s actual behavior. Where the scan reports external frame domains, explain their purpose. Reconnect or rescan after server-side fixes.
5. **Prepare review evidence.** Finalize exactly five positive cases and three negative cases for initial MCP review. Use REVIEW_CASES.md as a starting point, not a test log. Each positive needs a scenario, reproducible prompt, exact expected tool names and observable result. Each negative needs a scenario, why the plugin should not act, and the expected safe response. Run the cases with a dedicated test account or anonymously, as appropriate. Record the working workflows, provide a reviewer-accessible video URL, and add release notes for this version.
6. **Complete review details.** Edit the actual arrays in \`plugin.json\` → \`extensions["com.openai"].review.test_cases\`. Replace the untested starters and add entries until \`positive\` contains five cases and \`negative\` contains three. Do not upload bracketed sample inputs as finished cases. Each object needs \`description\` and \`prompt\`; positive cases also need \`tools_triggered\` (a string of expected tool names) and \`expected_behavior\`. Include the reason and expected safe response in each negative case’s description. Keep any \`review.demo_recording_url\` and \`publication.release_notes\`. For an update, keep your finalized cases instead of uploading new starters, or omit \`test_cases\` to preserve cases already imported by OpenAI; an empty object clears them. Repack with plugin.json at the ZIP root. Under **Metadata & Skills → Review information → Review details**, check the imported cases. They are read-only there; to change them, edit your package and re-upload. When sign-in is required, provide dedicated reviewer credentials, login/tenant details and instructions only through the secure portal. Use sample data and a test account that does not require private-network access or interactive MFA approval.
7. **Submit, then publish.** Select the draft, choose **Submit for review**, and complete the policy attestations. Track Review status and email feedback. If approved, choose **Publish plugin** when you want the listing to go live. SoftTech AI cannot complete or certify these steps for you.

**Schema compatibility:** OpenAI documents authentication under each server’s plural \`extensions.com.openai.auth\` in \`mcp.json\`, not in \`plugin.json\`. The unmodified Agent Plugins 1.0.0 MCP schema rejects this server extension even though it accepts the base transport. Keep the OpenAI declaration for this package and check import in the OpenAI portal; the local report is not proof of portal acceptance.

Official references: [Packaging](https://developers.openai.com/plugins/build/plugins), [submission and field reference](https://developers.openai.com/plugins/deploy/submission), [validation errors](https://developers.openai.com/plugins/deploy/submission-errors), [plugin guidelines](https://developers.openai.com/plugins/plugin-guidelines).
`;
}
