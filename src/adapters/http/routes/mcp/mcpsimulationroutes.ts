import express, { type RequestHandler } from "express";
import {
  simulateMcpToolController,
  testMcpApiController,
  listMcpToolsController,
} from "../../controllers/mcp/mcpsimulationcontroller";
import {
  isSimulationMultipart,
  MAX_SIMULATION_UPLOAD_BYTES,
} from "../../controllers/mcp/simulationUploadTransport";
import {
  authenticateToken,
  requireCompanyOrAdmin,
  requireRole,
} from "../../../../infrastructure/middlewares/AuthMiddleware/authmiddleware";
import { mcpLimiter } from "../../../../infrastructure/middlewares/RateLimitMiddleware/rateLimiter";

export const McpSimulationRoutes = express.Router();

const rawSimulationUpload = express.raw({
  type: (req) => isSimulationMultipart(req.headers["content-type"]),
  limit: MAX_SIMULATION_UPLOAD_BYTES,
  inflate: false,
});

const readSimulationUpload: RequestHandler = (req, res, next) => {
  if (!isSimulationMultipart(req.get("Content-Type"))) {
    if (req.is("application/json")) return next();
    res.status(415).json({ success: false, error: "Send JSON or a multipart simulation request." });
    return;
  }
  // A cross-origin HTML form can carry a session cookie, but it cannot set this
  // non-simple header. Reject it before allocating or reading any upload bytes.
  if (req.get("X-SoftTech-Upload") !== "1") {
    res.status(403).json({ success: false, error: "Use the authenticated simulator to send files." });
    return;
  }
  rawSimulationUpload(req, res, (error?: { status?: number }) => {
    if (!error) return next();
    const status = error.status === 413 ? 413 : 400;
    res.status(status).json({
      success: false,
      error: status === 413 ? "The simulation upload is too large." : "Invalid multipart simulation request.",
    });
  });
};

// Protect discovery and execution with the same per-request workspace identity.
const simulatorAccess = [mcpLimiter, authenticateToken, requireRole("company", "admin"), requireCompanyOrAdmin];
McpSimulationRoutes.post("/:companyId/simulate", ...simulatorAccess, readSimulationUpload, simulateMcpToolController);
McpSimulationRoutes.post("/:companyId/test", ...simulatorAccess, readSimulationUpload, testMcpApiController);
McpSimulationRoutes.get("/:companyId/tools", ...simulatorAccess, listMcpToolsController);
