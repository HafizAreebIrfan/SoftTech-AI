import { callMcpTool } from "../mcp/mcpBridge";
import { useCartStore, type CartItemData } from "../../infrastructure/store/cartStore";
import type { WidgetAction } from "../../domain/entities/GenericWidget";

interface AddToCartOptions {
  item: Omit<CartItemData, "quantity">;
  quantity?: number;
  actions?: WidgetAction[];
  /** Backend record id passed to the cart/order tool (defaults to item.id). */
  recordId?: string | number;
}

export async function addToCartAndSync({
  item,
  quantity = 1,
  actions = [],
  recordId,
}: AddToCartOptions): Promise<void> {
  // 1. Local cart is always updated (drives badge count and persistent localStorage).
  useCartStore.getState().addItem(item, quantity);

  // Adding to a cart must not invoke order, booking or payment tools.
  const cartAction = actions.find(({ id, tool, enabled }) => enabled !== false && tool &&
    /(?:^|[^a-z])(?:add[_ -]?to[_ -]?(?:cart|bag)|add[_ -]?(?:cart|bag)[_ -]?item)(?:[^a-z]|$)/i.test(`${id} ${tool}`));
  if (cartAction?.tool) {
    try {
      await callMcpTool(cartAction.tool, {
        id: recordId ?? item.id,
        productId: recordId ?? item.id,
        quantity,
        ...(item.options ? { options: item.options } : {}),
      });
    } catch (err) {
      console.warn(
        "[cartFlow] cart/order background tool sync:",
        err,
      );
    }
  }
}
