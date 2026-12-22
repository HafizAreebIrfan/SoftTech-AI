import type { App } from "@modelcontextprotocol/ext-apps";

let connectedApp: App | null = null;
let toolInput: Record<string, unknown> | undefined;

export const setConnectedMcpApp = (app: App | null) => {
  connectedApp = app;
};
export const getConnectedMcpApp = () => connectedApp;
export const setMcpToolInput = (input?: Record<string, unknown>) => {
  toolInput = input;
};

const getOpenAi = () =>
  typeof window !== "undefined" ? (window as any).openai : undefined;

export const canCallMcpTools = (): boolean =>
  typeof getOpenAi()?.callTool === "function" || Boolean(connectedApp?.getHostCapabilities()?.serverTools);

export async function callMcpTool(
  toolName: string,
  args: Record<string, unknown>,
  options?: { allowFollowUp?: boolean },
): Promise<unknown> {
  const openai = getOpenAi();
  // Never replay a failed call through another transport: it may already have mutated data.
  if (typeof openai?.callTool === "function") {
    return openai.callTool(toolName, args);
  }
  if (connectedApp?.getHostCapabilities()?.serverTools) {
    return connectedApp.callServerTool({ name: toolName, arguments: args });
  }
  if (options?.allowFollowUp) {
    const prompt = `Execute tool "${toolName}" with arguments: ${JSON.stringify(args)}`;
    if (typeof openai?.sendFollowUpMessage === "function") {
      await openai.sendFollowUpMessage({ prompt });
      return null;
    }
    if (connectedApp?.getHostCapabilities()?.message) {
      const result = await connectedApp.sendMessage({
        role: "user",
        content: [{ type: "text", text: prompt }],
      });
      if (result.isError) throw new Error("The host could not send the follow-up message.");
      return null;
    }
  }
  throw new Error("This host does not support calling tools from the widget.");
}

export function sendFollowUpMessage(prompt: string): void {
  const openai = getOpenAi();
  if (typeof openai?.sendFollowUpMessage === "function") {
    void Promise.resolve(openai.sendFollowUpMessage({ prompt })).catch(console.warn);
  } else if (connectedApp?.getHostCapabilities()?.message) {
    void connectedApp.sendMessage({
      role: "user", content: [{ type: "text", text: prompt }],
    }).catch(console.warn);
  }
}

export type WidgetDisplayMode = "inline" | "fullscreen" | "pip";

export async function requestDisplayMode(mode: WidgetDisplayMode): Promise<boolean> {
  const openai = getOpenAi();
  try {
    if (typeof openai?.requestDisplayMode === "function") {
      const result = await openai.requestDisplayMode({ mode });
      return (result?.mode ?? mode) === mode;
    }
    const modes = connectedApp?.getHostContext()?.availableDisplayModes;
    if (!connectedApp || !modes?.includes(mode)) return false;
    return (await connectedApp.requestDisplayMode({ mode })).mode === mode;
  } catch {
    return false;
  }
}

export function getToolInput(): Record<string, any> | undefined {
  return getOpenAi()?.toolInput || toolInput ||
    (typeof window !== "undefined" ? (window as any).__WIDGET_DATA__?.toolInput : undefined);
}

export type HostClientKind = "chatgpt" | "claude" | "cursor" | "gemini" | "mcp-app" | "browser";

export function getHostClientHint(metadata?: Record<string, unknown>): HostClientKind {
  const metaHost = String(metadata?.hostClient || "").toLowerCase();
  if (metaHost === "chatgpt" || metaHost === "claude" || metaHost === "cursor" || metaHost === "gemini") {
    return metaHost;
  }
  if (getOpenAi()) return "chatgpt";
  if (connectedApp) return "mcp-app";
  return "browser";
}

export function openExternalUrl(href: string): void {
  let url: URL;
  try { url = new URL(href); } catch { return; }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return;
  const openai = getOpenAi();
  if (typeof openai?.openExternal === "function") {
    void Promise.resolve(openai.openExternal({ href: url.href })).catch(console.warn);
    return;
  }
  if (connectedApp?.getHostCapabilities()?.openLinks) {
    void connectedApp.openLink({ url: url.href }).catch(console.warn);
    return;
  }
  if (typeof window !== "undefined") window.open(url.href, "_blank", "noopener,noreferrer");
}
