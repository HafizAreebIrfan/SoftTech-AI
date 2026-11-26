import { CreditCardIcon } from "../../../../../assets/icons";
import indicators from "../../../../../styles/adminIndicators.module.css";
import viewStyles from "../../../../../styles/PlansTab.presentation.module.css";
import React from "react";
import styles from "../../../../../styles/adminpreview.module.css";
import { useThemeStore } from "../../../../../hooks/usetheme";

interface PlansTabProps {
  activePlan: string;
  handleSelectPlan: (plan: string) => void;
  isUpgrading: boolean;
  upgradeTarget: string;
  upgradeStatus: string;
}

const PlansTab: React.FC<PlansTabProps> = ({
  activePlan,
  handleSelectPlan,
  isUpgrading,
  upgradeTarget,
  upgradeStatus
}) => {
  const { colors, isDark } = useThemeStore();

  const emeraldBadgeStyle = {
    backgroundColor: isDark ? "rgba(5, 150, 105, 0.15)" : "rgba(5, 150, 105, 0.1)",
    color: colors.BrandEmerald,
    borderColor: isDark ? "rgba(5, 150, 105, 0.3)" : "rgba(5, 150, 105, 0.2)",
    borderStyle: "solid" as const,
    borderWidth: "1px"
  };

  return (
    <>
      <div className={styles.sectionCard}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}><CreditCardIcon size={18} /> Subscription & Plans Billing</h2>
          <span className={`${styles.badge} ${indicators.successBadge}`}>
            Active Plan: {activePlan}
          </span>
        </div>

        {/* Plan Selection Cards Grid */}
        <div className={styles.planGrid}>

          {/* TIER 1: STARTER */}
          <div
            className={[`${styles.planCard} ${activePlan === "Starter" ? styles.planCardActive : ""}`, (activePlan === "Starter" ? viewStyles.element1 : viewStyles.element2), (isDark ? viewStyles.surface3 : viewStyles.surface4)].filter(Boolean).join(" ")}

          >
            {activePlan === "Starter" && (
              <div className={[styles.planRibbon, viewStyles.surface5].filter(Boolean).join(" ")} >
                Current
              </div>
            )}
            <h3 className={[styles.planName, viewStyles.heading6].filter(Boolean).join(" ")} >Starter</h3>
            <div className={styles.planPrice}>
              <span className={[styles.planPriceAmount, viewStyles.text7].filter(Boolean).join(" ")} >$49</span>
              <span className={[styles.planPricePeriod, viewStyles.text8].filter(Boolean).join(" ")} >/mo</span>
            </div>
            <p className={viewStyles.paragraph9} >
              Ideal for teams configuring initial mock REST APIs and simple AI agents.
            </p>
            <ul className={[styles.planFeatures, viewStyles.text10].filter(Boolean).join(" ")} >
              <li className={styles.planFeatureItem}>✓ Up to 3 API Endpoints</li>
              <li className={styles.planFeatureItem}>✓ 5 Enabled MCP Tools</li>
              <li className={styles.planFeatureItem}>✓ Standard API Playground</li>
              <li className={[styles.planFeatureItem, viewStyles.element11].filter(Boolean).join(" ")} >✗ Custom Visual Widget Overrides</li>
            </ul>
            <button
              className={[activePlan === "Starter" ? styles.btnSecondary : styles.btnPrimary, viewStyles.button18, (activePlan === "Starter" ? viewStyles.button12 : viewStyles.button13), (activePlan === "Starter" ? viewStyles.button14 : viewStyles.button15), (activePlan === "Starter" ? viewStyles.button16 : viewStyles.button17)].filter(Boolean).join(" ")}

              disabled={activePlan === "Starter"}
              onClick={() => handleSelectPlan("Starter")}
            >
              {activePlan === "Starter" ? "Active Plan" : "Choose Starter"}
            </button>
          </div>

          {/* TIER 2: PRO */}
          <div
            className={[`${styles.planCard} ${activePlan === "Pro" ? styles.planCardActive : ""}`, (activePlan === "Pro" ? viewStyles.element19 : viewStyles.element20), (isDark ? viewStyles.surface21 : viewStyles.surface22)].filter(Boolean).join(" ")}

          >
            {activePlan === "Pro" && (
              <div className={[styles.planRibbon, viewStyles.surface23].filter(Boolean).join(" ")} >
                Current
              </div>
            )}
            <h3 className={[styles.planName, viewStyles.heading24].filter(Boolean).join(" ")} >Developer Pro</h3>
            <div className={styles.planPrice}>
              <span className={[styles.planPriceAmount, viewStyles.text25].filter(Boolean).join(" ")} >$149</span>
              <span className={[styles.planPricePeriod, viewStyles.text26].filter(Boolean).join(" ")} >/mo</span>
            </div>
            <p className={viewStyles.paragraph27} >
              Designed for fast-growing companies deploying dynamic widgets with security credentials.
            </p>
            <ul className={[styles.planFeatures, viewStyles.text28].filter(Boolean).join(" ")} >
              <li className={styles.planFeatureItem}>✓ Unlimited Registered APIs</li>
              <li className={styles.planFeatureItem}>✓ 20 Enabled MCP Tools</li>
              <li className={styles.planFeatureItem}>✓ Fully Interactive Playground</li>
              <li className={styles.planFeatureItem}>✓ Custom Visual Widget Overrides</li>
            </ul>
            <button
              className={[activePlan === "Pro" ? styles.btnSecondary : styles.btnPrimary, viewStyles.button35, (activePlan === "Pro" ? viewStyles.button29 : viewStyles.button30), (activePlan === "Pro" ? viewStyles.button31 : viewStyles.button32), (activePlan === "Pro" ? viewStyles.button33 : viewStyles.button34)].filter(Boolean).join(" ")}

              disabled={activePlan === "Pro"}
              onClick={() => handleSelectPlan("Pro")}
            >
              {activePlan === "Pro" ? "Active Plan" : "Choose Pro"}
            </button>
          </div>

          {/* TIER 3: ENTERPRISE */}
          <div
            className={[`${styles.planCard} ${activePlan === "Enterprise" ? styles.planCardActive : ""}`, (activePlan === "Enterprise" ? viewStyles.element36 : viewStyles.element37), (isDark ? viewStyles.surface38 : viewStyles.surface39)].filter(Boolean).join(" ")}

          >
            {activePlan === "Enterprise" && (
              <div className={[styles.planRibbon, viewStyles.surface40].filter(Boolean).join(" ")} >
                Current
              </div>
            )}
            <h3 className={[styles.planName, viewStyles.heading41].filter(Boolean).join(" ")} >Enterprise</h3>
            <div className={styles.planPrice}>
              <span className={[styles.planPriceAmount, viewStyles.text42].filter(Boolean).join(" ")} >$499</span>
              <span className={[styles.planPricePeriod, viewStyles.text43].filter(Boolean).join(" ")} >/mo</span>
            </div>
            <p className={viewStyles.paragraph44} >
              For high-volume transaction architectures requiring specialized SLA support.
            </p>
            <ul className={[styles.planFeatures, viewStyles.text45].filter(Boolean).join(" ")} >
              <li className={styles.planFeatureItem}>✓ Unlimited Endpoints & Tools</li>
              <li className={styles.planFeatureItem}>✓ Premium Dedicated Hosting Bridge</li>
              <li className={styles.planFeatureItem}>✓ Custom OAuth SSO Integration</li>
              <li className={styles.planFeatureItem}>✓ 24/7 Priority Support & SLA</li>
            </ul>
            <button
              className={[activePlan === "Enterprise" ? styles.btnSecondary : styles.btnPrimary, viewStyles.button52, (activePlan === "Enterprise" ? viewStyles.button46 : viewStyles.button47), (activePlan === "Enterprise" ? viewStyles.button48 : viewStyles.button49), (activePlan === "Enterprise" ? viewStyles.button50 : viewStyles.button51)].filter(Boolean).join(" ")}

              disabled={activePlan === "Enterprise"}
              onClick={() => handleSelectPlan("Enterprise")}
            >
              {activePlan === "Enterprise" ? "Active Plan" : "Choose Enterprise"}
            </button>
          </div>

        </div>
      </div>

      {/* Billing Summary Info */}
      <div className={styles.sectionCard}>
        <div className={styles.cardHeader}>
          <h3 className={[styles.cardTitle, viewStyles.heading53].filter(Boolean).join(" ")} ><CreditCardIcon size={18} /> Billing History</h3>
        </div>
        <table className={[styles.customTable, viewStyles.element54].filter(Boolean).join(" ")} >
          <thead>
            <tr>
              <th className={viewStyles.text55} >Billing Date</th>
              <th className={viewStyles.text56} >Billing Cycle</th>
              <th className={viewStyles.text57} >Payment Method</th>
              <th className={viewStyles.text58} >Total Invoiced</th>
              <th className={viewStyles.text59} >Receipt Status</th>
            </tr>
          </thead>
          <tbody>
            <tr className={viewStyles.element60} >
              <td className={viewStyles.text61} >July 15, 2026</td>
              <td className={viewStyles.text62} >Monthly Renewal [Pro]</td>
              <td className={viewStyles.text63} >Visa ending in 4242</td>
              <td className={viewStyles.text64} >$149.00</td>
              <td>
                <span className={viewStyles.text65} >PAID</span>
              </td>
            </tr>
            <tr className={viewStyles.element66} >
              <td className={viewStyles.text67} >June 15, 2026</td>
              <td className={viewStyles.text68} >Monthly Renewal [Pro]</td>
              <td className={viewStyles.text69} >Visa ending in 4242</td>
              <td className={viewStyles.text70} >$149.00</td>
              <td>
                <span className={viewStyles.text71} >PAID</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* UPGRADE LOADER OVERLAY */}
      {isUpgrading && (
        <div className={styles.modalOverlay}>
          <div
            className={[styles.modalContent, viewStyles.surface72].filter(Boolean).join(" ")}

          >
            <div
              className={viewStyles.element73}
            />
            <div>
              <h4 className={viewStyles.heading74} >
                Activating {upgradeTarget} Plan
              </h4>
              <p className={viewStyles.paragraph75} >
                {upgradeStatus}
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default PlansTab;
