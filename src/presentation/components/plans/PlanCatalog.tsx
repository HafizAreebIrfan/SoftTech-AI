import { useId } from "react";
import CheckIcon from "../../../assets/icons/CheckIcon";
import { PLAN_CATALOG } from "../../../domain/plans/planCatalog";
import styles from "../../../styles/planCatalog.module.css";
import type { PlanCatalogProps } from "../../../interfaces/common/planCatalog.interface";

export function PlanCatalog({
  billingPeriod,
  onBillingPeriodChange,
  onSelect,
  selectedPlan,
  currentPlan,
  prices,
  mode = "onboarding",
}: PlanCatalogProps) {
  const titleId = useId();

  return (
    <section className={styles.catalog} aria-labelledby={titleId}>
      <div className={styles.toolbar}>
        <div>
          <h2 id={titleId} className={styles.title}>Available plans</h2>
          <p className={styles.caption}>Annual rates are shown per month.</p>
        </div>
        <div className={styles.billing} role="group" aria-label="Billing frequency">
          <button
            type="button"
            aria-pressed={billingPeriod === "monthly"}
            onClick={() => onBillingPeriodChange("monthly")}
          >
            Monthly
          </button>
          <button
            type="button"
            aria-pressed={billingPeriod === "annual"}
            onClick={() => onBillingPeriodChange("annual")}
          >
            Annual
          </button>
        </div>
      </div>
      <div className={styles.grid}>
        {PLAN_CATALOG.map((plan) => {
          const serverPrice = prices?.find((entry) => entry.name === plan.name);
          const available = prices === undefined || Boolean(serverPrice);
          const requiresQuote = serverPrice?.requiresQuote ?? plan.name === "Enterprise";
          const price = prices === undefined
            ? plan[billingPeriod]
            : billingPeriod === "annual" ? serverPrice?.annualMonthlyPrice : serverPrice?.monthlyPrice;
          const isSelected = selectedPlan === plan.name;
          const isCurrent = currentPlan === plan.name;
          const actionLabel = !available ? "Currently unavailable" : mode === "review"
            ? `Review ${plan.name}`
            : plan.name === "Enterprise"
              ? "Request enterprise setup"
              : `Choose ${plan.name}`;

          return (
            <article
              key={plan.name}
              className={styles.card}
              data-plan={plan.name}
              data-selected={isSelected}
              data-current={isCurrent}
            >
              <div className={styles.cardHeader}>
                <h3 className={styles.planName}>{plan.name}</h3>
                <div className={styles.badges}>
                  {isCurrent && <span className={styles.current}>Current plan</span>}
                  {"recommended" in plan && plan.recommended && (
                    <span className={styles.recommended}>Recommended</span>
                  )}
                </div>
              </div>
              <p className={styles.price}>
                {!available ? "Unavailable" : requiresQuote ? "Custom" : price == null ? "Not recorded" : `$${price}`}
                {available && !requiresQuote && price != null && <small>/ month</small>}
              </p>
              <ul className={styles.features}>
                {plan.features.map((feature) => (
                  <li key={feature} className={styles.feature}>
                    <span className={styles.featureIcon} aria-hidden="true">
                      <CheckIcon size={16} color="currentColor" />
                    </span>
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className={styles.select}
                aria-pressed={mode === "review" ? isSelected : undefined}
                disabled={!available || (!requiresQuote && price == null)}
                onClick={() => onSelect(plan.name)}
              >
                {actionLabel}
              </button>
            </article>
          );
        })}
      </div>
    </section>
  );
}
