import { WalkthroughPreview } from "./WalkthroughPreview";
import styles from "../../../../styles/featureOverview.module.css";

export function FeatureOverview() {
  return (
    <div className={styles.overview}>
      <div className={styles.demo}><WalkthroughPreview kind="overview" title="From API definition to a usable result" /></div>
      <div className={styles.capabilities}>
        <article><h3>Bring the backend you already have.</h3><p>Import an OpenAPI, Swagger, or Postman definition. Choose which endpoints become tools instead of rebuilding your product.</p><span>API definitions → registered tools</span></article>
        <article><h3>Define what each request can do.</h3><p>Review authentication, inputs, and audience in one workspace. Your API’s permissions still govern access and actions.</p><span>Configured fields → explicit requests</span></article>
        <article><h3>Return something people can use.</h3><p>Show tickets, products, or documents in compatible assistants. Other clients still receive text and structured data.</p><span>Your response → the right presentation</span></article>
      </div>
    </div>
  );
}
