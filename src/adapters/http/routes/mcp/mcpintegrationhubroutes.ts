import express from "express";
import { getIntegrationImportController } from "../../controllers/mcp/mcpintegrationhubcontroller";

/**
 * Public, read-only MCP integration artifacts. The default response is a safe
 * universal manifest; Gemini configuration is available explicitly. Neither
 * response contains registered API credentials.
 */
export const McpIntegrationHubRoutes = express.Router();

McpIntegrationHubRoutes.get("/:mcpSlug", getIntegrationImportController);
