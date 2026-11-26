import express from "express";
import {
  simulateMcpToolController,
  listMcpToolsController,
} from "../../controllers/mcp/mcpsimulationcontroller";
import {
  authenticateToken,
  requireCompanyOrAdmin,
} from "../../../../infrastructure/middlewares/AuthMiddleware/authmiddleware";

export const McpSimulationRoutes = express.Router();

// Protected: the dashboard's live MCP simulation — registration credentials
// are injected server-side, the browser never handles upstream secrets.
McpSimulationRoutes.post(
  "/:companyId/simulate",
  authenticateToken,
  requireCompanyOrAdmin,
  simulateMcpToolController,
);

// Protected: live tools/list snapshot (same as an MCP client would see).
McpSimulationRoutes.get(
  "/:companyId/tools",
  authenticateToken,
  requireCompanyOrAdmin,
  listMcpToolsController,
);
