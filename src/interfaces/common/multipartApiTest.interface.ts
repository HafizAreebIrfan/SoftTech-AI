import type { ApiConnection } from "../auth/signup.interface";
import type { RegisteredSimulationTool } from "../../adapters/mcp/mcpClient";

export interface MultipartApiTestProps {
  api: ApiConnection;
  companyId: string | null;
}

export interface SavedMultipartTest {
  companyId: string;
  apiId: string;
  expectedUpdatedAt: string;
  tool: RegisteredSimulationTool;
}
