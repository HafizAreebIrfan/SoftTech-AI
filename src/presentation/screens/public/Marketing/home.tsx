import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import BoltIcon from "../../../../assets/icons/BoltIcon";
import CheckIcon from "../../../../assets/icons/CheckIcon";
import ChevronDownIcon from "../../../../assets/icons/ChevronDownIcon";
import DatabaseIcon from "../../../../assets/icons/DatabaseIcon";
import LockIcon from "../../../../assets/icons/LockIcon";
import RightArrowIcon from "../../../../assets/icons/RightArrow";
import SlidersIcon from "../../../../assets/icons/SlidersIcon";
import { FileJsonIcon } from "../../../../assets/icons/WorkspaceIcons";
import {
  PLAN_CATALOG,
  type BillingPeriod,
} from "../../../../domain/plans/planCatalog";
import { ProductExample } from "./ProductExample";
import { BrandPanel } from "../../../components/common/BrandPanel";
import { useMarketingMotion } from "./useMarketingMotion";
import { FeatureOverview } from "./FeatureOverview";
import { PipelineDiagram } from "./PipelineDiagram";
import { WalkthroughPreview } from "./WalkthroughPreview";
import { PublicAnchor } from "../../../components/common/PublicAnchor";
import { BackToTop } from "../../../components/common/BackToTop";
import { scrollPublicPage } from "../../../../utils/publicScroll";
import type { ExampleKind } from "../../../../types/marketing.types";
import {
  marketingFaqs,
  planDescriptions,
  setupSteps,
  useCases,
} from "./marketingContent";
import styles from "../../../../styles/home.module.css";

const formatPrice = (value: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);

const Homescreen = () => {
  const rootRef = useRef<HTMLElement>(null);
  useMarketingMotion(rootRef);
  const [exampleKind, setExampleKind] = useState<ExampleKind>("tickets");
  const [billingPeriod, setBillingPeriod] = useState<BillingPeriod>("monthly");
  const [activeFaq, setActiveFaq] = useState<number | null>(null);

  const exploreExample = (kind: ExampleKind) => {
    setExampleKind(kind);
    const target = document.getElementById("hero-demo");
    if (target) scrollPublicPage(target);
    requestAnimationFrame(() =>
      document
        .getElementById(`example-tab-${kind}`)
        ?.focus({ preventScroll: true }),
    );
  };

  return (
    <main
      ref={rootRef}
      id="main-content"
      tabIndex={-1}
      className={styles.homeWrapper}
    >
      <section
        data-motion-hero
        className={styles.hero}
        aria-labelledby="home-heading"
      >
        <div data-motion-intro className={styles.heroCopy}>
          <p className={styles.productLabel}>
            <span aria-hidden="true" /> Your APIs, ready for AI
          </p>
          <h1 id="home-heading">Bring your product into the conversation.</h1>
          <p className={styles.heroDescription}>
            Let people find a product, check a ticket, or open a document from
            their AI assistant. SoftTech AI connects your existing APIs to the
            tools and interfaces that make it possible.
          </p>
          <div className={styles.heroActions}>
            <Link to="/signup" className={styles.primaryButton}>
              Create your free account <RightArrowIcon size={18} />
            </Link>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => exploreExample("tickets")}
            >
              Try the example
            </button>
          </div>
          <p className={styles.heroNote}>
            Start with your existing backend. Review each tool before you
            connect.
          </p>
        </div>
        <div data-parallax-preview className={styles.heroProduct}>
          <div
            data-parallax-layer
            className={styles.heroDepth}
            aria-hidden="true"
          />
          <BrandPanel className={styles.heroPanel}>
            <p className={styles.heroPanelLabel}>
              See the connection in action.
            </p>
            <ProductExample
              branded
              kind={exampleKind}
              onKindChange={setExampleKind}
            />
          </BrandPanel>
        </div>
        <div className={styles.compatibility}>
          <p>Connect to the tools your team uses.</p>
          <ul aria-label="Private MCP client connection options">
            <li>ChatGPT</li>
            <li>Claude</li>
            <li>Cursor</li>
            <li>Claude Code</li>
          </ul>
        </div>
      </section>

      <section
        id="features-section"
        className={styles.problemSection}
        aria-labelledby="problem-heading"
      >
        <div className={styles.sectionIntro}>
          <h2 id="problem-heading">
            Your product has the answers.
            <br />
            Give AI a way to reach them.
          </h2>
          <p>
            Your inventory, tickets, and documents live behind your APIs. An
            assistant needs defined tools to retrieve that data and perform the
            actions you allow.
          </p>
        </div>
        <FeatureOverview />
      </section>

      <section
        id="scroll-track"
        data-setup-story
        className={styles.stepsSection}
        aria-labelledby="steps-heading"
      >
        <div data-setup-columns className={styles.setupStory}>
          <div className={styles.storySticky}>
            <h2 id="steps-heading">From an API file to an AI connection.</h2>
            <p>Keep your backend. Set up the connection in four steps.</p>
            <div data-setup-sticky className={styles.storyPin}><BrandPanel className={styles.storyPanel}><PipelineDiagram /></BrandPanel></div>
          </div>
          <ol className={styles.setupSteps}>
            {setupSteps.map((step, index) => (
              <li data-setup-step key={step.title}>
                <span className={styles.stepNumber} aria-hidden="true">
                  {index + 1}
                </span>
                <div className={styles.stepBody}>
                  <h3>{step.title}</h3>
                  <p>{step.description}</p>
                  <span className={styles.stepDetail}>{step.detail}</span>
                  <WalkthroughPreview kind={step.kind} title={step.title} compact />
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className={styles.setupFootnote}>
          <FileJsonIcon size={19} />
          <p>
            OpenAPI 3.0 / 3.1, Swagger 2.0, and Postman 2.0 / 2.1. Manual API
            setup is available too.
          </p>
          <Link to="/signup">
            Set up your first tool <RightArrowIcon size={16} />
          </Link>
        </div>
      </section>

      <section
        id="industry-stack-section"
        className={styles.useCasesSection}
        aria-labelledby="usecases-heading"
      >
        <div className={styles.useCasesIntro}>
          <h2 id="usecases-heading">
            Let people work with your product,
            <br />
            where they’re already asking.
          </h2>
          <p>
            The interface follows the data you return. Start with a workflow
            your users already need.
          </p>
        </div>
        <div className={styles.useCases}>
          {useCases.map((useCase, index) => (
            <article key={useCase.kind}>
              <span className={styles.useCaseIndex} aria-hidden="true">
                {index === 0 ? (
                  <SlidersIcon size={23} />
                ) : index === 1 ? (
                  <DatabaseIcon size={23} />
                ) : (
                  <FileJsonIcon size={23} />
                )}
              </span>
              <h3>{useCase.title}</h3>
              <p>{useCase.description}</p>
              <button
                type="button"
                onClick={() => exploreExample(useCase.kind)}
              >
                {useCase.link} <RightArrowIcon size={16} />
              </button>
            </article>
          ))}
        </div>
        <p className={styles.hostNote}>
          Interactive views depend on the host and your configured tools. Text
          and structured data remain available to clients without widget
          support.
        </p>
      </section>

      <section
        className={styles.controlSection}
        aria-labelledby="control-heading"
      >
        <div className={styles.controlIntro}>
          <span data-control-depth className={styles.controlIcon}>
            <LockIcon size={26} />
          </span>
          <h2 id="control-heading">
            You choose the tools.
            <br />
            Your API keeps the rules.
          </h2>
          <p>
            Choose which requests are registered, who they’re for, and how they
            appear. Existing upstream permissions still govern the data and
            actions.
          </p>
          <PublicAnchor hash="faq-section" className={styles.textLink}>
            Understand the setup <RightArrowIcon size={17} />
          </PublicAnchor>
        </div>
        <div className={styles.controlList}>
          <div>
            <h3>Keep credentials server-side</h3>
            <p>
              Configure upstream authentication in the workspace. Credentials do
              not belong in model-visible responses or your OpenAI draft
              package.
            </p>
          </div>
          <div>
            <h3>Review inputs and actions</h3>
            <p>
              Check request fields, audience, and returned data. Record editing
              needs a registered update tool with a suitable contract.
            </p>
          </div>
          <div>
            <h3>Test before sharing</h3>
            <p>
              Inspect actual tool results in the simulator. Importing an API
              definition does not verify that the request will work.
            </p>
          </div>
        </div>
      </section>

      <section
        id="pricing-section"
        className={styles.pricingSection}
        aria-labelledby="pricing-heading"
      >
        <div className={styles.pricingHeader}>
          <div>
            <h2 id="pricing-heading">Start with your first connection.</h2>
            <p>Choose a plan as your workspace grows.</p>
          </div>
          <div
            className={styles.billingToggle}
            role="group"
            aria-label="Billing period"
          >
            <button
              type="button"
              aria-pressed={billingPeriod === "monthly"}
              onClick={() => setBillingPeriod("monthly")}
            >
              Monthly
            </button>
            <button
              type="button"
              aria-pressed={billingPeriod === "annual"}
              onClick={() => setBillingPeriod("annual")}
            >
              Annual
            </button>
          </div>
        </div>
        <div className={styles.pricingGrid}>
          {PLAN_CATALOG.map((plan) => {
            const price =
              billingPeriod === "annual" ? plan.annual : plan.monthly;
            const recommended = "recommended" in plan && plan.recommended;
            return (
              <article
                className={`${styles.plan} ${recommended ? styles.recommendedPlan : ""}`}
                key={plan.name}
                aria-label={`${plan.name} plan`}
              >
                <div className={styles.planHeading}>
                  <h3>{plan.name}</h3>
                  {recommended ? <span>For growing teams</span> : null}
                </div>
                <p className={styles.planDescription}>
                  {planDescriptions[plan.name]}
                </p>
                <div className={styles.price}>
                  {price === null ? (
                    <strong>Let’s talk</strong>
                  ) : (
                    <>
                      <strong>{formatPrice(price)}</strong>
                      <span>/ month</span>
                    </>
                  )}
                </div>
                <p className={styles.billingNote}>
                  {price === null
                    ? "Discuss a plan for your organization."
                    : price === 0
                      ? "A free plan for your first setup."
                      : billingPeriod === "annual"
                        ? `${formatPrice(price * 12)} billed annually. USD, before tax.`
                        : "Billed monthly. USD, before tax."}
                </p>
                <ul>
                  {plan.features.map((feature) => (
                    <li key={feature}>
                      <CheckIcon size={16} />
                      {feature}
                    </li>
                  ))}
                </ul>
                <Link
                  to="/signup"
                  className={
                    recommended ? styles.primaryButton : styles.planButton
                  }
                >
                  {price === null
                    ? "Discuss during setup"
                    : plan.monthly === 0
                      ? "Start with Starter"
                      : "Choose Neural Pro"}
                  <RightArrowIcon size={16} />
                </Link>
              </article>
            );
          })}
        </div>
        <p className={styles.pricingDisclaimer}>
          Plan selection and billing details are completed in your workspace. A
          paid-plan request is not an activated subscription.
        </p>
      </section>

      <section
        id="faq-section"
        className={styles.faqSection}
        aria-labelledby="faq-heading"
      >
        <div className={styles.faqIntro}>
          <h2 id="faq-heading">
            A few things
            <br />
            before you start.
          </h2>
          <p>What you need, what connects, and what remains in your control.</p>
        </div>
        <div className={styles.faqList}>
          {marketingFaqs.map((faq, index) => (
            <div className={styles.faqItem} key={faq.question}>
              <h3>
                <button
                  id={`faq-question-${index}`}
                  type="button"
                  aria-expanded={activeFaq === index}
                  aria-controls={`faq-answer-${index}`}
                  onClick={() =>
                    setActiveFaq((current) =>
                      current === index ? null : index,
                    )
                  }
                >
                  {faq.question}
                  <ChevronDownIcon size={18} />
                </button>
              </h3>
              <div
                id={`faq-answer-${index}`}
                role="region"
                aria-labelledby={`faq-question-${index}`}
                hidden={activeFaq !== index}
              >
                <p>{faq.answer}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className={styles.finalSection} aria-labelledby="final-heading">
        <div className={styles.finalBrand} aria-hidden="true">
          <BoltIcon size={38} />
        </div>
        <h2 id="final-heading">
          Start with one API.
          <br />
          Show what your product can do.
        </h2>
        <p>
          Bring a request your users already need. Configure it, test it, and
          connect it to their assistant.
        </p>
        <Link to="/signup" className={styles.primaryButton}>
          Create your free account <RightArrowIcon size={18} />
        </Link>
      </section>
      <BackToTop />
    </main>
  );
};

export default Homescreen;
