import { BuildingIcon, BoxIcon, SlidersIcon, CodeIcon, CreditCardIcon } from "../../../../../assets/icons";
import styles from "../../../../../styles/adminpreview.module.css";
import type { McpTool } from "../types";

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  mcpTools: McpTool[];
}
const items = [
  { tab: "onboarding", label: "Setup & Onboarding", Icon: BuildingIcon },
  { tab: "apis", label: "API Management", Icon: BoxIcon },
  { tab: "mcp-tools", label: "MCP Tool Definitions", Icon: SlidersIcon },
  { tab: "playground", label: "Testing Playground", Icon: CodeIcon },
  { tab: "plans", label: "Plans & Subscriptions", Icon: CreditCardIcon },
];
export default function Sidebar({ activeTab, setActiveTab }: SidebarProps) {
  return <div className={styles.sidebar}>{items.map(({ tab, label, Icon }) => <button key={tab} type="button" className={`${styles.sidebarBtn} ${activeTab === tab ? styles.activeSidebarBtn : ""}`} onClick={() => setActiveTab(tab)}><Icon size={17} />{label}</button>)}</div>;
}
