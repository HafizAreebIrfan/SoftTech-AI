import { Request, Response, NextFunction } from "express";
import { CompanyModel } from "../../../persistence/models/companies/register/companyinfo";
import { env } from "../../../../infrastructure/config/env";
import {
  buildIntegrationArtifact,
  normalizeIntegrationArtifactTarget,
} from "../../../../application/useCases/mcp/buildintegrationartifact";

/**
 * Public integration artifacts expose only the hosted MCP URL and a safe tool
 * inventory. Credentials and complete API registration records stay private.
 *
 * GET /api/integration/:mcpSlug
 * GET /api/integration/:mcpSlug?target=manifest|gemini[&download=1]
 *
 * `target=mcp` remains an alias for the manifest for existing consumers.
 */

const PUBLIC_COMPANY_PROJECTION = {
  _id: 0,
  companyName: 1,
  mcpSlug: 1,
  "apis.name": 1,
  "apis.mcpToolName": 1,
  "apis.mcpDescription": 1,
  "apis.method": 1,
  "apis.endpoint": 1,
} as const;

const publicBaseUrl = (req: Request): string => {
  if (env.PUBLIC_BASE_URL) {
    const configured = new URL(env.PUBLIC_BASE_URL);
    if (!/^https?:$/.test(configured.protocol)) {
      throw new Error("PUBLIC_BASE_URL must be an HTTP(S) URL");
    }
    return configured.origin;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("PUBLIC_BASE_URL is required for production integration artifacts");
  }
  const host = String(req.get("host") || "");
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host)) {
    throw new Error("Untrusted host for local integration artifact");
  }
  return `http://${host}`;
};

const sendArtifact = (
  res: Response,
  filename: string,
  body: unknown,
  download: boolean,
) => {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `${download ? "attachment" : "inline"}; filename="${filename}"`,
  );
  res.status(200).send(JSON.stringify(body, null, 2));
};

export async function getIntegrationImportController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const slug = String(req.params.mcpSlug || "").trim().toLowerCase();
    if (!slug) {
      res.status(400).json({ success: false, error: "MCP slug is required" });
      return;
    }

    const target = normalizeIntegrationArtifactTarget(req.query.target);
    if (!target) {
      res.status(400).json({
        success: false,
        error:
          'Unsupported integration artifact target. Use "manifest" or "gemini".',
      });
      return;
    }

    const company = await CompanyModel.findOne(
      { mcpSlug: slug },
      PUBLIC_COMPANY_PROJECTION,
    ).lean();
    if (!company) {
      res.status(404).json({
        success: false,
        error: `No MCP server registered for slug "${slug}"`,
      });
      return;
    }

    const artifact = buildIntegrationArtifact(
      company,
      publicBaseUrl(req),
      target,
    );
    const download = String(req.query.download || "") === "1";
    sendArtifact(res, artifact.filename, artifact.body, download);
  } catch (error) {
    next(error);
  }
}
