import type { RegisteredSimulationTool } from "../../adapters/mcp/mcpClient";

export interface MultipartRunFieldsProps {
  tool: RegisteredSimulationTool;
  args: Record<string, string>;
  files: ReadonlyMap<string, File>;
  onArgsChange: (args: Record<string, string>) => void;
  onFilesChange: (files: ReadonlyMap<string, File>) => void;
  disabled?: boolean;
}
