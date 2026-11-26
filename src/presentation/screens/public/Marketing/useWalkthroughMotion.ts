import { useEffect, useRef, type RefObject } from "react";
import type { MarketingTimeline, MotionEngine, WalkthroughKind, WalkthroughState } from "../../../../types/marketing.types";

export function buildWalkthroughTimeline(root: HTMLElement, gsap: MotionEngine, onComplete: () => void) {
  const scenes = Array.from(root.querySelectorAll<HTMLElement>("[data-scene]"));
  const cursor = root.querySelector<HTMLElement>("[data-demo-cursor]");
  const progress = root.querySelector<HTMLElement>("[data-demo-progress]");
  const timeline = gsap.timeline({ paused: true, defaults: { ease: "power2.out" }, onComplete });
  scenes.forEach((scene, index) => {
    const start = index * 4.6;
    const items = scene.querySelectorAll("[data-motion-item]");
    const result = scene.querySelector("[data-motion-result]");
    timeline.fromTo(scene, { opacity: index === 0 ? 1 : 0, y: index === 0 ? 0 : 14 }, { opacity: 1, y: 0, duration: 0.45, immediateRender: false }, start);
    timeline.fromTo(items, { opacity: 0.35, y: 8 }, { opacity: 1, y: 0, duration: 0.55, stagger: 0.34, immediateRender: false }, start + 0.35);
    if (result) timeline.fromTo(result, { opacity: 0.3, y: 6 }, { opacity: 1, y: 0, duration: 0.4, immediateRender: false }, start + 2.1);
    if (cursor) {
      timeline.fromTo(cursor, { opacity: 0, x: 0, y: 0 }, { opacity: 0.85, x: -42, y: -34, duration: 0.65, immediateRender: false }, start + 0.45);
      timeline.to(cursor, { scale: 0.8, duration: 0.12 }, start + 1.3);
      timeline.to(cursor, { scale: 1, x: 3, y: -8, duration: 0.65 }, start + 1.5);
      timeline.to(cursor, { opacity: 0, duration: 0.25 }, start + 2.3);
    }
    if (index < scenes.length - 1) timeline.to(scene, { opacity: 0, y: -8, duration: 0.35 }, start + 4.2);
  });
  if (progress) timeline.fromTo(progress, { scaleX: 0 }, { scaleX: 1, transformOrigin: "left center", duration: scenes.length * 4.6, ease: "none" }, 0);
  return timeline;
}

export function useWalkthroughMotion(scope: RefObject<HTMLElement | null>, kind: WalkthroughKind, paused: boolean, replay: number, onState: (state: WalkthroughState) => void) {
  const timelineRef = useRef<MarketingTimeline | null>(null);
  const pausedRef = useRef(paused);
  const visibleRef = useRef(false);

  useEffect(() => {
    pausedRef.current = paused;
    const timeline = timelineRef.current;
    if (!timeline || timeline.progress() >= 1) return;
    if (paused || !visibleRef.current || document.hidden) timeline.pause();
    else timeline.play();
  }, [paused]);

  useEffect(() => {
    const root = scope.current;
    if (!root || typeof window.matchMedia !== "function") { onState("static"); return; }
    let alive = true;
    let requested = false;
    let dispose: (() => void) | undefined;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    onState(reduced.matches ? "static" : "loading");
    const resumeIfVisible = () => {
      const timeline = timelineRef.current;
      if (!timeline) return;
      if (!visibleRef.current || pausedRef.current || document.hidden) timeline.pause();
      else if (timeline.progress() < 1) timeline.play();
    };
    const load = () => {
      if (requested || reduced.matches) return;
      requested = true;
      import("gsap").then(({ gsap }) => {
        if (!alive) return;
        const media = gsap.matchMedia();
        media.add("(prefers-reduced-motion: no-preference)", () => {
          const timeline = buildWalkthroughTimeline(root, gsap, () => { if (alive) onState("finished"); });
          timelineRef.current = timeline;
          onState("playing");
          resumeIfVisible();
          return () => { timelineRef.current = null; };
        }, root);
        dispose = () => media.revert();
        root.dataset.walkthroughReady = "true";
      }).catch(() => { if (alive) onState("static"); });
    };
    const observer = typeof IntersectionObserver === "undefined" ? undefined : new IntersectionObserver((entries) => {
      visibleRef.current = entries[0]?.isIntersecting === true;
      if (visibleRef.current) load();
      resumeIfVisible();
    }, { threshold: 0.28 });
    if (observer) observer.observe(root);
    else { visibleRef.current = true; load(); }
    const onMediaChange = () => {
      if (reduced.matches) onState("static");
      else if (!requested) { onState("loading"); if (visibleRef.current) load(); }
    };
    reduced.addEventListener("change", onMediaChange);
    document.addEventListener("visibilitychange", resumeIfVisible);
    return () => {
      alive = false;
      observer?.disconnect();
      reduced.removeEventListener("change", onMediaChange);
      document.removeEventListener("visibilitychange", resumeIfVisible);
      dispose?.();
      timelineRef.current = null;
      delete root.dataset.walkthroughReady;
    };
  }, [scope, kind, replay, onState]);
}
