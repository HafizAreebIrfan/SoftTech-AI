import { useEffect, type RefObject } from "react";
import type { MotionEngine, TriggerEngine } from "../../../../types/marketing.types";

export function createPipelineTimeline(root: HTMLElement, gsap: MotionEngine) {
  const input = root.querySelector("[data-pipeline-line='input']");
  const output = root.querySelector("[data-pipeline-line='output']");
  const inputPacket = root.querySelector("[data-pipeline-packet='input']");
  const outputPacket = root.querySelector("[data-pipeline-packet='output']");
  const gateway = root.querySelector("[data-pipeline-node='gateway']");
  const assistant = root.querySelector("[data-pipeline-node='assistant']");
  const halo = root.querySelector("[data-pipeline-halo]");
  const result = root.querySelector("[data-pipeline-result]");
  const story = root.querySelector("[data-setup-columns]") ?? root.querySelector("[data-setup-story]");
  if (!input || !output || !gateway || !assistant || !story) return;
  const timeline = gsap.timeline({
    defaults: { ease: "none" },
    scrollTrigger: { id: "marketing-pipeline", trigger: story, start: "top 70%", end: "bottom 82%", scrub: 0.85, invalidateOnRefresh: true },
  });
  timeline.fromTo(input, { scaleY: 0 }, { scaleY: 1, duration: 1.15, transformOrigin: "top center" }, 0);
  if (inputPacket) timeline.fromTo(inputPacket, { y: 0, autoAlpha: 0 }, { y: 36, autoAlpha: 1, duration: 0.9 }, 0.1).to(inputPacket, { autoAlpha: 0, duration: 0.15 }, 1.05);
  timeline.fromTo(gateway, { scale: 0.975 }, { scale: 1, duration: 0.55, ease: "power2.out" }, 1.05);
  if (halo) timeline.fromTo(halo, { scale: 0.96, opacity: 0 }, { scale: 1.04, opacity: 0.6, duration: 0.45 }, 1.05).to(halo, { opacity: 0, scale: 1.08, duration: 0.5 }, 1.5);
  timeline.fromTo(output, { scaleY: 0 }, { scaleY: 1, duration: 1.15, transformOrigin: "top center" }, 1.65);
  if (outputPacket) timeline.fromTo(outputPacket, { y: 0, autoAlpha: 0 }, { y: 36, autoAlpha: 1, duration: 0.95 }, 1.8).to(outputPacket, { autoAlpha: 0, duration: 0.15 }, 2.75);
  timeline.fromTo(assistant, { opacity: 0.6, y: 8 }, { opacity: 1, y: 0, duration: 0.65, ease: "power2.out" }, 2.7);
  if (result) timeline.fromTo(result, { opacity: 0.5 }, { opacity: 1, duration: 0.5 }, 2.9);
  return timeline;
}

export function createMarketingMotion(root: HTMLElement, gsap: MotionEngine, ScrollTrigger: TriggerEngine) {
  gsap.registerPlugin(ScrollTrigger);
  const media = gsap.matchMedia();
  let introPlayed = false;
  let frame = 0;
  let disposed = false;
  let lastWidth = 0;
  let lastHeight = 0;
  const refresh = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => { if (!disposed) ScrollTrigger.refresh(); });
  };
  const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver((entries) => {
    const size = entries[0]?.contentRect;
    if (!size || size.width === lastWidth && size.height === lastHeight) return;
    lastWidth = size.width;
    lastHeight = size.height;
    refresh();
  });

  media.add({ desktop: "(min-width: 1024px)", motion: "(prefers-reduced-motion: no-preference)" }, (context) => {
    if (!context.conditions?.desktop || !context.conditions.motion) return;
    root.dataset.scrollMotion = "active";
    const intro = root.querySelector<HTMLElement>("[data-motion-intro]");
    if (intro && !introPlayed && intro.getBoundingClientRect().bottom > 0) {
      introPlayed = true;
      gsap.fromTo(intro, { y: 18, opacity: 0.85 }, { y: 0, opacity: 1, duration: 0.65, ease: "power2.out", clearProps: "transform,opacity" });
    }
    const hero = root.querySelector<HTMLElement>("[data-motion-hero]");
    const depth = root.querySelector<HTMLElement>("[data-parallax-layer]");
    if (hero && depth) gsap.fromTo(depth, { y: -18 }, { y: 18, ease: "none", scrollTrigger: { id: "marketing-hero-depth", trigger: hero, start: "top bottom", end: "bottom top", scrub: 0.6, invalidateOnRefresh: true } });
    const preview = root.querySelector<HTMLElement>("[data-parallax-preview]");
    if (hero && preview) gsap.fromTo(preview, { y: -10 }, { y: 10, ease: "none", scrollTrigger: { id: "marketing-preview-depth", trigger: hero, start: "top bottom", end: "bottom top", scrub: 0.6 } });
    const columns = root.querySelector<HTMLElement>("[data-setup-columns]");
    const sticky = root.querySelector<HTMLElement>("[data-setup-sticky]");
    if (columns && sticky && sticky.offsetHeight < window.innerHeight - 135) ScrollTrigger.create({
      id: "marketing-setup-pin", trigger: sticky, endTrigger: columns, pin: sticky, pinSpacing: false,
      start: "top 108px", end: () => `bottom ${108 + sticky.offsetHeight}px`,
      invalidateOnRefresh: true, anticipatePin: 1,
    });
    createPipelineTimeline(root, gsap);
    const steps = Array.from(root.querySelectorAll<HTMLElement>("[data-setup-step]"));
    steps.forEach((step, index) => ScrollTrigger.create({
      id: `marketing-step-${index}`, trigger: step, start: "top 58%", end: "bottom 58%",
      onToggle: (trigger) => { step.dataset.currentStep = trigger.isActive ? "true" : "false"; },
    }));
    const controlDepth = root.querySelector<HTMLElement>("[data-control-depth]");
    if (controlDepth) gsap.fromTo(controlDepth, { y: -12 }, { y: 12, ease: "none", scrollTrigger: { id: "marketing-control-depth", trigger: controlDepth.parentElement, start: "top bottom", end: "bottom top", scrub: 0.7 } });
    observer?.observe(root);
    refresh();
    return () => {
      delete root.dataset.scrollMotion;
      steps.forEach((step) => delete step.dataset.currentStep);
      observer?.disconnect();
      cancelAnimationFrame(frame);
    };
  }, root);
  document.fonts?.ready.then(() => { if (!disposed) refresh(); });

  return () => {
    disposed = true;
    cancelAnimationFrame(frame);
    observer?.disconnect();
    media.revert();
    delete root.dataset.scrollMotion;
  };
}

export function useMarketingMotion(rootRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof window.matchMedia !== "function") return;
    const desktop = window.matchMedia("(min-width: 1024px)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let active = true;
    let loading = false;
    let dispose: (() => void) | undefined;
    const loadWhenEligible = () => {
      if (!desktop.matches || reducedMotion.matches || loading || dispose) return;
      loading = true;
      Promise.all([import("gsap"), import("gsap/ScrollTrigger")]).then(([engine, plugin]) => {
        if (active) dispose = createMarketingMotion(root, engine.gsap, plugin.ScrollTrigger);
      }).catch(() => { loading = false; });
    };
    desktop.addEventListener("change", loadWhenEligible);
    reducedMotion.addEventListener("change", loadWhenEligible);
    loadWhenEligible();
    return () => {
      active = false;
      desktop.removeEventListener("change", loadWhenEligible);
      reducedMotion.removeEventListener("change", loadWhenEligible);
      dispose?.();
    };
  }, [rootRef]);
}
