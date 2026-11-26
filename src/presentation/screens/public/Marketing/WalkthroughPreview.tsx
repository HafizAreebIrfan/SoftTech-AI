import { useRef, useState } from "react";
import CheckIcon from "../../../../assets/icons/CheckIcon";
import BoltIcon from "../../../../assets/icons/BoltIcon";
import RightArrowIcon from "../../../../assets/icons/RightArrow";
import { FileJsonIcon, TableIcon } from "../../../../assets/icons/WorkspaceIcons";
import type { WalkthroughPreviewProps } from "../../../../interfaces/common/marketing.interface";
import type { WalkthroughState } from "../../../../types/marketing.types";
import { useWalkthroughMotion } from "./useWalkthroughMotion";
import styles from "../../../../styles/walkthroughPreview.module.css";

export function WalkthroughPreview({ kind, title, compact = false }: WalkthroughPreviewProps) {
  const scope = useRef<HTMLElement>(null);
  const [paused, setPaused] = useState(false);
  const [replay, setReplay] = useState(0);
  const [playback, setPlayback] = useState<WalkthroughState>("loading");
  useWalkthroughMotion(scope, kind, paused, replay, setPlayback);
  const overview = kind === "overview";

  return (
    <figure ref={scope} className={`${styles.preview} ${compact ? styles.compact : ""}`} data-walkthrough={kind}>
      <div className={styles.topbar}><span><FileJsonIcon size={16} /> {title}</span><span>Illustrated preview</span></div>
      <div className={styles.stage} aria-hidden="true">
        {(kind === "import" || overview) ? <div data-scene className={styles.scene}>
          <div className={styles.sceneLabel}>Bring your API definition</div>
          <div data-motion-item className={styles.file}><FileJsonIcon size={27} /><div><strong>launch-api.json</strong><span>Postman collection</span></div></div>
          <div className={styles.formatRow}><span>OpenAPI</span><span>Swagger</span><span className={styles.selectedFormat}>Postman</span></div>
          <div className={styles.requestList}>{["/tickets", "/products", "/pages"].map((path) => <div data-motion-item className={styles.requestRow} key={path}><span>GET</span><code>{path}</code><CheckIcon size={15} /></div>)}</div>
          <div data-motion-result className={styles.sceneFooter}>Choose the requests to register.</div>
        </div> : null}
        {(kind === "configure" || overview) ? <div data-scene className={`${styles.scene} ${overview ? styles.secondaryScene : ""}`}>
          <div className={styles.sceneLabel}>Define the tool’s inputs</div>
          <div data-motion-item className={styles.toolName}><BoltIcon size={19} /><div><strong>list_tickets</strong><span>GET /tickets</span></div></div>
          <div className={styles.fieldList}><div data-motion-item><span>Authentication</span><strong>API key <span className={styles.masked}>••••••••</span></strong></div><div data-motion-item><span>Input</span><strong>status <small>String</small></strong></div><div data-motion-item><span>Audience</span><strong>Customer</strong></div><div data-motion-item><span>Presentation</span><strong><TableIcon size={14} /> Record / table</strong></div></div>
          <div data-motion-result className={styles.sceneFooter}>Review fields and access before testing.</div>
        </div> : null}
        {(kind === "test" || overview) ? <div data-scene className={`${styles.scene} ${overview ? styles.secondaryScene : ""}`}>
          <div className={styles.sceneLabel}>Inspect the returned data</div>
          <div data-motion-item className={styles.arguments}><span>list_tickets</span><code>{'{ "status": "open" }'}</code></div>
          <div data-motion-item className={styles.sampleRecords}><div><span>LAUNCH-24</span><strong>Review the onboarding flow</strong><small>In progress · Alex</small></div><div><span>LAUNCH-25</span><strong>Write the release notes</strong><small>In progress · Sam</small></div></div>
          <div data-motion-result className={styles.sceneFooter}>Sample response shown. No request is executed.</div>
        </div> : null}
        {(kind === "connect" || overview) ? <div data-scene className={`${styles.scene} ${overview ? styles.secondaryScene : ""}`}>
          <div className={styles.sceneLabel}>Use a private MCP connection</div>
          <div data-motion-item className={styles.connectionField}><span>Your workspace connection</span><code>your-workspace / mcp</code></div>
          <div data-motion-item className={styles.clients}><span>Claude</span><span>Cursor</span><span>Claude Code</span><span>Gemini</span></div>
          <div data-motion-item className={styles.clientResult}><span className={styles.resultIcon}><BoltIcon size={17} /></span><div><span>Show the launch tickets.</span><strong>Review the onboarding flow</strong><small>Sample assistant view</small></div></div>
          <div data-motion-result className={styles.sceneFooter}>Client setup required. OpenAI drafts are separate.</div>
        </div> : null}
        <span data-demo-cursor className={styles.cursor}><RightArrowIcon size={19} /></span>
      </div>
      <figcaption>{overview ? "Import a definition, configure a tool, inspect a result, then connect a client." : "A short illustration of this step. No live API calls or account changes."}</figcaption>
      <div className={styles.controls}><div className={styles.progressTrack} aria-hidden="true"><span data-demo-progress /></div><button type="button" aria-label={paused ? `Play ${title} animation` : `Pause ${title} animation`} aria-pressed={paused} disabled={playback === "static" || playback === "loading" || playback === "finished"} onClick={() => setPaused((value) => !value)}>{paused ? "Play" : "Pause"}</button><button type="button" aria-label={`Replay ${title} animation`} disabled={playback === "static" || playback === "loading"} onClick={() => { setPaused(false); setReplay((value) => value + 1); }}>Replay</button><span className={styles.playbackLabel} role="status">{playback === "static" ? "Static preview" : playback === "finished" ? "Preview complete" : paused ? "Paused" : ""}</span></div>
    </figure>
  );
}
