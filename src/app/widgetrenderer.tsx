import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { GenericWidgetRenderer } from "../presentation/widgets/components";
import "../styles/typography.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <GenericWidgetRenderer />
  </StrictMode>,
);
