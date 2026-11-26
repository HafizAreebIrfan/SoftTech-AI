import { Link } from "@tanstack/react-router";
import BoltIcon from "../../../assets/icons/BoltIcon";
import { env } from "../../../infrastructure/config/env";
import styles from "../../../styles/footer.module.css";
import { PublicAnchor } from "./PublicAnchor";

const Footer = () => (
  <footer className={styles.footer}>
    <div className={styles.footerContainer}>
      <div className={styles.footerGrid}>
        <div className={styles.brandColumn}>
          <Link to="/" className={styles.brand}>
            <span aria-hidden="true">
              <BoltIcon size={21} />
            </span>
            SoftTech AI
          </Link>
          <p>
            Connect your existing APIs to the AI assistants your users work
            with.
          </p>
        </div>
        <nav aria-label="Product links">
          <h2>Product</h2>
          <PublicAnchor hash="features-section">
            What it does
          </PublicAnchor>
          <PublicAnchor hash="scroll-track">
            How it works
          </PublicAnchor>
          <PublicAnchor hash="industry-stack-section">
            Use cases
          </PublicAnchor>
          <PublicAnchor hash="pricing-section">
            Pricing
          </PublicAnchor>
        </nav>
        <nav aria-label="Workspace links">
          <h2>Your workspace</h2>
          <Link to="/signup">Create account</Link>
          <Link to="/login">Log in</Link>
          {env.isDev ? (
            <>
              <a href="/preview.html" target="_blank" rel="noreferrer">
                Widget preview
              </a>
              <Link to="/checkoutdummy">Checkout preview</Link>
            </>
          ) : null}
        </nav>
        <nav aria-label="Help links">
          <h2>Get help</h2>
          <PublicAnchor hash="faq-section">
            Common questions
          </PublicAnchor>
          <a href={`mailto:${env.supportEmail}`}>Email support</a>
          <a
            href="https://modelcontextprotocol.io/"
            target="_blank"
            rel="noreferrer"
          >
            About MCP
          </a>
        </nav>
      </div>
      <div className={styles.footerBottom}>
        <span>© {new Date().getFullYear()} SoftTech AI.</span>
        <p>Designed and Developed by SoftTech. Made in Pakistan.</p>
      </div>
    </div>
  </footer>
);

export default Footer;
