import Ajv2020 from "ajv/dist/2020";
import pluginSchema from "./schemas/plugin.schema.json";
import mcpSchema from "./schemas/mcp.schema.json";
import { OpenAiExportError } from "./openAiPluginConfig";

const ajv = new Ajv2020();
const validatePlugin = ajv.compile(pluginSchema);
const validateMcp: (value: unknown) => boolean = ajv.compile(mcpSchema);

export function checkOpenAiPackageSchemas(plugin: object, mcp: { $schema: string; mcpServers: Record<string, { type: string; url: string; extensions?: object }> }) {
  if (!validatePlugin(plugin)) throw new OpenAiExportError(500, "PLUGIN_SCHEMA_INVALID", "The generated plugin manifest did not match the packaged Agent Plugins schema.");
  if (validateMcp(mcp)) return { plugin: "passed", mcp: "passed" } as const;

  // OpenAI documents a server extension that the unmodified 1.0.0 transport schema disallows.
  const entries = Object.entries(mcp.mcpServers);
  if (entries.length === 1) {
    const [[slug, { extensions, ...transport }]] = entries;
    if (extensions && Object.hasOwn(extensions, "com.openai") && validateMcp({ ...mcp, mcpServers: { [slug]: transport } })) {
      return { plugin: "passed", mcp: "openai_extension_not_in_portable_schema",
        detail: "Agent Plugins 1.0.0 rejects the server-level extensions property. The base transport passed without it; the ZIP retains OpenAI’s documented extensions.com.openai.auth. Confirm import in the OpenAI dashboard." } as const;
    }
  }
  throw new OpenAiExportError(500, "MCP_SCHEMA_INVALID", "The generated MCP transport did not match the packaged Agent Plugins schema.");
}
