import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import BoltIcon from "../../../../assets/icons/BoltIcon";
import CheckIcon from "../../../../assets/icons/CheckIcon";
import LeftArrowIcon from "../../../../assets/icons/LeftArrow";
import RightArrowIcon from "../../../../assets/icons/RightArrow";
import { FileJsonIcon, PencilIcon } from "../../../../assets/icons/WorkspaceIcons";
import fieldPack from "../../../../assets/marketing/field-pack.svg";
import headphones from "../../../../assets/marketing/studio-headphones.svg";
import type { ExampleKind } from "../../../../types/marketing.types";
import type { ProductExampleProps } from "../../../../interfaces/common/marketing.interface";
import styles from "../../../../styles/productExample.module.css";

const exampleKinds: ExampleKind[] = ["tickets", "products", "documents"];
const examples = {
  tickets: { label: "Tickets", endpoint: "GET /tickets", prompt: "Show the open tickets for our launch.", response: "Here are the two tickets returned by your API." },
  products: { label: "Products", endpoint: "GET /products", prompt: "Show me a few products from our catalog.", response: "Here are two products from your catalog response." },
  documents: { label: "Documents", endpoint: "GET /pages", prompt: "Find our launch checklist.", response: "I found the launch checklist and the handoff notes." },
} as const;
const tickets = [
  { id: "LAUNCH-24", title: "Review the onboarding flow", owner: "Alex", priority: "High", description: "Check the welcome screen and the first connection step before the release." },
  { id: "LAUNCH-25", title: "Write the release notes", owner: "Sam", priority: "Medium", description: "Summarize the changes that customers will see in the next release." },
] as const;
const products = [
  { id: "pack", title: "Field pack", price: "$68", detail: "20 L, weather-resistant fabric", image: fieldPack, description: "A lightweight everyday pack with a padded laptop sleeve and two side pockets." },
  { id: "headphones", title: "Studio headphones", price: "$129", detail: "Wireless, 30-hour battery", image: headphones, description: "Over-ear headphones with soft ear cushions and a detachable audio cable." },
] as const;
const documents = [
  { id: "checklist", title: "Launch checklist", detail: "Product team", version: 3 },
  { id: "handoff", title: "Customer handoff notes", detail: "Support team", version: 2 },
] as const;

export function ProductExample({ kind, onKindChange, branded = false }: ProductExampleProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [completed, setCompleted] = useState<string[]>([]);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const backButton = useRef<HTMLButtonElement>(null);
  const restoreId = useRef<string | null>(null);
  const activeKind = useRef(kind);
  const example = examples[kind];
  const visibleId = activeKind.current === kind ? selectedId : null;
  const selectedTicket = kind === "tickets" ? tickets.find((ticket) => ticket.id === visibleId) : undefined;
  const selectedProduct = kind === "products" ? products.find((product) => product.id === visibleId) : undefined;
  const selectedDocument = kind === "documents" ? documents.find((document) => document.id === visibleId) : undefined;

  useEffect(() => {
    if (activeKind.current !== kind) {
      activeKind.current = kind;
      setSelectedId(null);
      return;
    }
    if (selectedId) backButton.current?.focus({ preventScroll: true });
    else if (restoreId.current) {
      document.getElementById(restoreId.current)?.focus({ preventScroll: true });
      restoreId.current = null;
    }
  }, [kind, selectedId]);

  const changeKind = (next: ExampleKind) => {
    restoreId.current = null;
    setSelectedId(null);
    onKindChange(next);
  };
  const openRecord = (id: string, opener: HTMLButtonElement) => {
    restoreId.current = opener.id;
    setSelectedId(id);
  };
  const goBack = () => setSelectedId(null);
  const selectWithKeyboard = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % exampleKinds.length;
    else if (event.key === "ArrowLeft") next = (index + exampleKinds.length - 1) % exampleKinds.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = exampleKinds.length - 1;
    else return;
    event.preventDefault();
    changeKind(exampleKinds[next]);
    tabs.current[next]?.focus();
  };

  return (
    <div id="hero-demo" className={`${styles.example} ${branded ? styles.branded : ""}`}>
      <div className={styles.connection} aria-label="Your API connects through SoftTech AI to an assistant">
        <span className={styles.apiNode}><FileJsonIcon size={19} /><span>Your API<code>{example.endpoint}</code></span></span>
        <span className={styles.connectionLine} aria-hidden="true"><RightArrowIcon size={16} /></span>
        <span className={styles.gatewayNode}><BoltIcon size={20} /><span>SoftTech AI</span></span>
        <span className={styles.connectionLine} aria-hidden="true"><RightArrowIcon size={16} /></span>
        <span className={styles.chatNode}>AI assistant</span>
      </div>
      <div className={styles.window}>
        <div className={styles.windowHeader}>
          <span className={styles.windowTitle}>Your product, in a conversation</span>
          <span className={styles.sampleLabel}>Interactive example</span>
        </div>
        <div className={styles.tabs} role="tablist" aria-label="Product examples">
          {exampleKinds.map((next, index) => (
            <button key={next} ref={(node) => { tabs.current[index] = node; }} type="button" role="tab" id={`example-tab-${next}`} aria-controls={`example-panel-${next}`} aria-selected={kind === next} tabIndex={kind === next ? 0 : -1} onKeyDown={(event) => selectWithKeyboard(event, index)} onClick={() => changeKind(next)}>
              {examples[next].label}
            </button>
          ))}
        </div>
        <div className={styles.conversation} role="tabpanel" id={`example-panel-${kind}`} aria-labelledby={`example-tab-${kind}`} key={kind}>
          <div className={styles.prompt}><p>{example.prompt}</p><span>You</span></div>
          <div className={styles.response}>
            <span className={styles.assistantMark} aria-hidden="true"><BoltIcon size={17} /></span>
            <div className={styles.responseContent}>
              <p className={styles.responseText}>{example.response}</p>
              <div className={styles.result}>
                {selectedTicket || selectedProduct || selectedDocument ? (
                  <div className={styles.detail}>
                    <button ref={backButton} type="button" className={styles.backButton} onClick={goBack}><LeftArrowIcon size={15} /> Back to {example.label.toLowerCase()}</button>
                    {selectedTicket ? (
                      <>
                        <span className={styles.recordId}>{selectedTicket.id}</span>
                        <h3>{selectedTicket.title}</h3>
                        <dl className={styles.detailFacts}><div><dt>Status</dt><dd>{completed.includes(selectedTicket.id) ? "Done" : "In progress"}</dd></div><div><dt>Assignee</dt><dd>{selectedTicket.owner}</dd></div><div><dt>Priority</dt><dd>{selectedTicket.priority}</dd></div></dl>
                        <p>{selectedTicket.description}</p>
                        <button type="button" className={styles.exampleAction} disabled={completed.includes(selectedTicket.id)} onClick={() => setCompleted((items) => [...items, selectedTicket.id])}>{completed.includes(selectedTicket.id) ? <CheckIcon size={16} /> : <PencilIcon size={16} />}{completed.includes(selectedTicket.id) ? "Done in this example" : "Mark done in this example"}</button>
                      </>
                    ) : selectedProduct ? (
                      <div className={styles.productDetail}><img src={selectedProduct.image} alt={selectedProduct.title} width={160} height={120} /><h3>{selectedProduct.title}</h3><span className={styles.productPrice}>{selectedProduct.price}</span><p>{selectedProduct.description}</p></div>
                    ) : selectedDocument ? (
                      <><div className={styles.documentHeader}><h3>{selectedDocument.title}</h3><span>Version {selectedDocument.version}</span></div><div className={styles.documentBody}><h4>{selectedDocument.id === "checklist" ? "Before the release" : "Help customers get started"}</h4><p>This sample document keeps its headings, lists, and table.</p><ul><li>Review the first connection.</li><li>Check the request and returned data.</li></ul><table><caption>Release ownership</caption><thead><tr><th scope="col">Task</th><th scope="col">Owner</th></tr></thead><tbody><tr><td>Product walkthrough</td><td>Product team</td></tr><tr><td>Handoff notes</td><td>Support team</td></tr></tbody></table></div></>
                    ) : null}
                  </div>
                ) : kind === "tickets" ? (
                  <div className={styles.ticketList}>
                    {tickets.map((ticket) => <button type="button" id={`sample-ticket-${ticket.id}`} className={styles.ticketRow} key={ticket.id} onClick={(event) => openRecord(ticket.id, event.currentTarget)}><span className={styles.recordId}>{ticket.id}</span><strong>{ticket.title}</strong><span className={styles.ticketMeta}><span className={`${styles.status} ${completed.includes(ticket.id) ? styles.done : ""}`}>{completed.includes(ticket.id) ? "Done" : "In progress"}</span><span>{ticket.priority} priority</span><span>{ticket.owner}</span></span><RightArrowIcon className={styles.recordArrow} size={17} /></button>)}
                  </div>
                ) : kind === "products" ? (
                  <div className={styles.products}>
                    {products.map((product) => <button type="button" id={`sample-product-${product.id}`} className={styles.product} key={product.id} onClick={(event) => openRecord(product.id, event.currentTarget)}><span className={styles.productImage}><img src={product.image} alt="" width={320} height={240} /></span><strong>{product.title}</strong><span>{product.detail}</span><span className={styles.productPrice}>{product.price}<span className={styles.productOpen}>View product <RightArrowIcon size={14} /></span></span></button>)}
                  </div>
                ) : (
                  <div className={styles.documentList}>
                    {documents.map((document) => <button type="button" id={`sample-document-${document.id}`} className={styles.documentRow} key={document.id} onClick={(event) => openRecord(document.id, event.currentTarget)}><span className={styles.documentIcon} aria-hidden="true"><FileJsonIcon size={23} /></span><span><strong>{document.title}</strong><span>{document.detail}, version {document.version}</span></span><RightArrowIcon size={16} /></button>)}
                  </div>
                )}
              </div>
              <p className={styles.interactionHint} aria-live="polite">{selectedId ? "Explore the record, then go back to the list." : "Select a record to see how it opens."}</p>
            </div>
          </div>
        </div>
        <div className={styles.exampleFooter}><span>Sample data only. No live API calls.</span><button type="button" onClick={() => { restoreId.current = null; setCompleted([]); setSelectedId(null); }}>Reset example</button></div>
      </div>
    </div>
  );
}
