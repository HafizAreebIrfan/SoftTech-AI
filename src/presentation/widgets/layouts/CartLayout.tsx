import React, { useMemo } from "react";
import { WidgetLayoutProps } from "../../../interfaces/mcp/normalizedwidget.interface";
import { renderImage } from "../helper/RenderImage";
import { extractRecordImages } from "../helper/RenderImage/getproxiedimageurl";
import { renderCurrency } from "../helper/RenderCurrency";
import { useCartStore, parseNumericPrice } from "../../../infrastructure/store/cartStore";
import { callMcpTool, openExternalUrl } from "../../../utils/mcp";
import { appendChatUrlToCheckout } from "../../../utils/checkout";
import { getWidgetCommerceMetadata, resolveCartCheckoutUrl } from "../../../utils/checkout/widgetCommerce";
import styles from "../../../styles/cartlayout.module.css";
import TrashIcon from "../../../assets/icons/TrashIcon";
import PlusIcon from "../../../assets/icons/Plus";
import { CreditCardIcon } from "../../../assets/icons/WorkspaceIcons";
import { MinusIcon } from "../../../assets/icons/WidgetIcons";

interface CartLineItem {
  id: string | number;
  title: string;
  price: number;
  quantity: number;
  total: number;
  discountPercentage?: number;
  discountedTotal?: number;
  thumbnail?: unknown;
  options?: Record<string, unknown>;
}

export const CartLayout: React.FC<WidgetLayoutProps> = ({
  data,
  records = [],
  actions = [],
  metadata = getWidgetCommerceMetadata(),
}) => {
  const zustandItems = useCartStore((state) => state.items);
  const removeItem = useCartStore((state) => state.removeItem);
  const updateQuantity = useCartStore((state) => state.updateQuantity);
  const clearCart = useCartStore((state) => state.clearCart);

  const { lineItems, cartSummary } = useMemo(() => {
    const rawData = (data || {}) as Record<string, any>;
    let targetCart: Record<string, any> = {};

    if (Array.isArray(rawData.carts) && rawData.carts.length > 0) {
      targetCart = rawData.carts[0];
    } else if (rawData.products && Array.isArray(rawData.products)) {
      targetCart = rawData;
    } else if (records.length > 0 && typeof records[0] === "object") {
      targetCart = records[0] as Record<string, any>;
    }

    const rawProducts: any[] = Array.isArray(targetCart.products) ? targetCart.products :
      Array.isArray(rawData.products) ? rawData.products : [];

    let items: CartLineItem[] = [];

    if (rawProducts.length > 0) {
      items = rawProducts.filter((product) => product && typeof product === "object" && !Array.isArray(product)).map((p, idx) => ({
        id: p.id ?? idx,
        title: p.title || p.$title || `Product #${idx + 1}`,
        price: Number(p.price || p.$price || 0),
        quantity: Number(p.quantity || 1),
        total: Number(p.total || p.price * (p.quantity || 1) || 0),
        discountPercentage: p.discountPercentage,
        discountedTotal: p.discountedTotal,
        thumbnail: extractRecordImages(p, [], metadata.mediaBaseUrl)[0],
        options: p.options,
      }));
    } else if (zustandItems.length > 0) {
      items = zustandItems.map((zi) => {
        const priceNum = parseNumericPrice(zi.price);
        const qty = zi.quantity || 1;
        return {
          id: zi.id,
          title: zi.title,
          price: priceNum,
          quantity: qty,
          total: priceNum * qty,
          thumbnail: zi.image || undefined,
          options: zi.options,
        };
      });
    }

    const totalAmount =
      Number(targetCart.total || rawData.total) ||
      items.reduce((acc, i) => acc + (i.total || i.price * i.quantity), 0);

    const discountedTotal =
      Number(targetCart.discountedTotal || rawData.discountedTotal) ||
      items.reduce(
        (acc, i) =>
          acc + (i.discountedTotal || i.total || i.price * i.quantity),
        0,
      );

    const totalQuantity =
      Number(targetCart.totalQuantity || rawData.totalQuantity) ||
      items.reduce((acc, i) => acc + i.quantity, 0);

    return {
      lineItems: items,
      cartSummary: {
        totalAmount,
        discountedTotal,
        totalQuantity,
        userId: targetCart.userId || rawData.userId,
        cartId: targetCart.id || rawData.id,
      },
    };
  }, [data, records, zustandItems, metadata.mediaBaseUrl]);

  const handleUpdateQty = async (id: string | number, newQty: number) => {
    if (newQty <= 0) {
      handleRemove(id);
      return;
    }
    updateQuantity(id, newQty);

    const updateTool = actions.find((a: any) =>
      /update.*cart|edit.*cart|cart.*quantity/i.test(a?.id || a?.tool || a?.label || ""),
    )?.tool;
    if (updateTool) {
      try {
        await callMcpTool(updateTool, { id, productId: id, quantity: newQty });
      } catch (err) {
        console.warn("[CartLayout] Update cart tool call:", err);
      }
    }
  };

  const handleRemove = async (id: string | number) => {
    removeItem(id);

    const deleteTool = actions.find((a: any) =>
      /delete.*cart|remove.*cart|cart.*delete/i.test(a?.id || a?.tool || a?.label || ""),
    )?.tool;
    if (deleteTool) {
      try {
        await callMcpTool(deleteTool, { id, productId: id });
      } catch (err) {
        console.warn("[CartLayout] Remove cart item tool call:", err);
      }
    }
  };

  const handleClear = async () => {
    clearCart();

    const clearTool = actions.find((a: any) =>
      /clear.*cart|empty.*cart/i.test(a?.id || a?.tool || a?.label || ""),
    )?.tool;
    if (clearTool) {
      try {
        await callMcpTool(clearTool, {});
      } catch (err) {
        console.warn("[CartLayout] Clear cart tool call:", err);
      }
    }
  };

  const checkoutUrl = resolveCartCheckoutUrl(
    metadata,
    lineItems,
    cartSummary.discountedTotal || cartSummary.totalAmount,
    cartSummary.cartId,
  );
  const finalCheckoutUrl = checkoutUrl ? appendChatUrlToCheckout(checkoutUrl) : undefined;

  return (
    <section className={styles.container}>
      {/* Header */}
      <header className={styles.header}>
        <h1 className={styles.title}>Shopping Cart</h1>
        <div className={styles.headerActions}>
          {lineItems.length > 0 && (
            <button
              type="button"
              className={styles.clearCartBtn}
              onClick={handleClear}
              title="Clear all items from cart"
            >
              <TrashIcon size={16} /> Clear Cart
            </button>
          )}
        </div>
      </header>

      {/* Cart Content Grid */}
      <div className={styles.cartGrid}>
        {/* Left Column: Products List */}
        <div className={styles.itemsCard}>
          <h3 className={styles.sectionTitle}>
            Cart Items ({lineItems.length})
          </h3>

          <div className={styles.itemsList}>
            {lineItems.length === 0 ? (
              <p className={styles.emptyCartText}>
                No items found in this cart.
              </p>
            ) : (
              lineItems.map((item) => (
                <div key={item.id} className={styles.itemRow}>
                  <div className={styles.itemImage}>
                    {renderImage(item.thumbnail, item.title, "cover")}
                  </div>

                  <div className={styles.itemInfo}>
                    <span className={styles.itemTitle}>{item.title}</span>
                    <div className={styles.itemMeta}>
                      <span>{renderCurrency(item.price)} each</span>
                      {item.discountPercentage ? (
                        <span className={styles.discountBadge}>
                          -{item.discountPercentage}%
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className={styles.stepper}>
                    <button
                      type="button"
                      className={styles.stepperBtn}
                      onClick={() => handleUpdateQty(item.id, item.quantity - 1)}
                      aria-label="Decrease quantity"
                    >
                      <MinusIcon size={14} />
                    </button>
                    <span className={styles.stepperQty}>{item.quantity}</span>
                    <button
                      type="button"
                      className={styles.stepperBtn}
                      onClick={() => handleUpdateQty(item.id, item.quantity + 1)}
                      aria-label="Increase quantity"
                    >
                      <PlusIcon size={14} />
                    </button>
                  </div>

                  <div className={styles.itemPriceGroup}>
                    <span className={styles.itemTotal}>
                      {renderCurrency(item.discountedTotal || item.total)}
                    </span>
                  </div>

                  <button
                    type="button"
                    className={styles.deleteBtn}
                    onClick={() => handleRemove(item.id)}
                    aria-label={`Remove ${item.title}`}
                    title="Remove item"
                  >
                    <TrashIcon size={16} />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right Column: Order Summary */}
        <div className={styles.summaryCard}>
          <h3 className={styles.sectionTitle}>Order Summary</h3>

          <div className={styles.summaryRows}>
            <div className={styles.summaryRow}>
              <span>Items Total ({cartSummary.totalQuantity})</span>
              <span>{renderCurrency(cartSummary.totalAmount)}</span>
            </div>

            {cartSummary.discountedTotal < cartSummary.totalAmount && (
              <div className={`${styles.summaryRow} ${styles.summaryRowDiscount}`}>
                <span>Discounts Applied</span>
                <span>
                  -
                  {renderCurrency(
                    cartSummary.totalAmount - cartSummary.discountedTotal,
                  )}
                </span>
              </div>
            )}

            <div className={styles.summaryRowTotal}>
              <span>Total</span>
              <span className={styles.totalAmount}>
                {renderCurrency(
                  cartSummary.discountedTotal || cartSummary.totalAmount,
                )}
              </span>
            </div>
          </div>

          {finalCheckoutUrl && (
            <a
              href={finalCheckoutUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`${styles.checkoutButton} ${styles.checkoutLink}`}
              onClick={(event) => {
                event.preventDefault();
                openExternalUrl(finalCheckoutUrl);
              }}
            >
              <CreditCardIcon size={18} />
              <span>Proceed to Checkout</span>
            </a>
          )}
        </div>
      </div>
    </section>
  );
};
