import type { McpToolResultPayload } from "../../domain/entities/GenericWidget";
import type { CartItemData } from "../../infrastructure/store/cartStore";
import { catalogPayload } from "./catalog";
import { mapCatalogPayload } from "./mapcatalog";
import { tablePayload } from "./table";
import { dashboardPayload } from "./dashboard";
import { detailBookingPayload, detailNoAvailabilityPayload } from "./detail";
import { productDetailPayload } from "./productDetail";
import { weatherPayload } from "./weather";
import { aqiPayload } from "./aqi";
import { cartPayload, cartItems } from "./cart";
import { workItemPayload, documentCreatedPayload, documentPendingPayload, documentReturnedPayload } from "./semanticRecords";
import { documentListPayload } from "./documents";
import { ticketManagementPayload, ticketDetailPayload, ticketEmptyPayload, ticketPendingPayload, ticketFailurePayload, type TicketPreviewScenario } from "./tickets";

export interface PreviewFixture {
  /** Label shown in the preview toolbar dropdown. */
  label: string;
  /** The tool result the widget renders. */
  payload: McpToolResultPayload;
  /** "cart" fixtures also seed the cart store and open the full-cart overlay. */
  kind?: "cart" | "tickets" | "documents";
  ticketScenario?: TicketPreviewScenario;
  /** Items to seed into the cart store (only read for kind === "cart"). */
  cartItems?: CartItemData[];
}

/**
 * Every layout the generic widget can render, each backed by a realistic
 * fixture. The preview toolbar maps over this list. These fixtures double as a
 * living reference for the exact `structuredContent` shape the backend emits.
 */
const mapOnlyPayload: McpToolResultPayload = {
  ...mapCatalogPayload,
  structuredContent: {
    ...mapCatalogPayload.structuredContent,
    title: "Map-Only View (Cars)",
    metadata: {
      uiEnabled: false,
      mapEnabled: true,
      mapOnly: true,
    },
  },
};

export const PREVIEW_FIXTURES: PreviewFixture[] = [
  { label: "Work items (generic)", payload: workItemPayload },
  { label: "Document (confirmed creation)", payload: documentCreatedPayload },
  { label: "Document (pending request)", payload: documentPendingPayload },
  { label: "Document (returned only)", payload: documentReturnedPayload },
  { label: "Catalog (products)", payload: catalogPayload },
  { label: "Map catalog (cars)", payload: mapCatalogPayload },
  { label: "Map-Only Mode (UI disabled, Map enabled)", payload: mapOnlyPayload },
  { label: "Table (orders · admin)", payload: tablePayload },
  { label: "Dashboard (admin)", payload: dashboardPayload },
  { label: "Detail — booking calendar", payload: detailBookingPayload },
  { label: "Detail — no availability data", payload: detailNoAvailabilityPayload },
  { label: "Product detail", payload: productDetailPayload },
  { label: "Weather", payload: weatherPayload },
  { label: "Air quality (AQI)", payload: aqiPayload },
  { label: "Cart overlay", payload: cartPayload, kind: "cart", cartItems },
  { label: "Ticket management (list & local actions)", payload: ticketManagementPayload, kind: "tickets", ticketScenario: "list" },
  { label: "Ticket management (nested detail)", payload: ticketDetailPayload, kind: "tickets", ticketScenario: "detail" },
  { label: "Ticket management (empty results)", payload: ticketEmptyPayload, kind: "tickets", ticketScenario: "empty" },
  { label: "Ticket management (pending update)", payload: ticketPendingPayload, kind: "tickets", ticketScenario: "pending" },
  { label: "Ticket management (rejected update)", payload: ticketFailurePayload, kind: "tickets", ticketScenario: "failure" },
  { label: "Document list (formatted & editable)", payload: documentListPayload, kind: "documents" },
];

