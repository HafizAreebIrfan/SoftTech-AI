import { useEffect, type RefObject } from "react";
import { registerPublicScrollDriver } from "../utils/publicScroll";

export function usePublicScroll(wrapperRef: RefObject<HTMLDivElement | null>, contentRef: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const wrapper = wrapperRef.current;
    const content = contentRef.current;
    if (!wrapper || !content || typeof window.matchMedia !== "function") return;
    let alive = true;
    let cleanup: (() => void) | undefined;
    let loading = false;
    const eligible = window.matchMedia("(min-width: 1024px) and (pointer: fine) and (prefers-reduced-motion: no-preference)");

    const activate = () => {
      if (!eligible.matches || loading || cleanup) return;
      loading = true;
      Promise.all([import("gsap"), import("gsap/ScrollTrigger"), import("gsap/ScrollSmoother")]).then(([engine, trigger, plugin]) => {
        if (!alive || !eligible.matches) { loading = false; return; }
        engine.gsap.registerPlugin(trigger.ScrollTrigger, plugin.ScrollSmoother);
        const smoother = plugin.ScrollSmoother.create({
          wrapper,
          content,
          smooth: 1,
          smoothTouch: false,
          normalizeScroll: false,
          effects: false,
          onFocusIn: () => false,
        });
        wrapper.dataset.smoothScroll = "active";
        const unregister = registerPublicScrollDriver({ scrollTo: (target) => {
          if (typeof target === "number") smoother.scrollTo(target, true);
          else smoother.scrollTo(target, true, "top 108px");
        } });
        let frame = 0;
        const focusVisibleControl = (event: FocusEvent) => {
          const target = event.target;
          if (!(target instanceof HTMLElement) || !content.contains(target)) return;
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(() => {
            const box = target.getBoundingClientRect();
            if (box.top < 98 || box.bottom > window.innerHeight - 24) smoother.scrollTo(target, true, "top 120px");
          });
        };
        const alignHash = () => {
          const id = window.location.hash.slice(1);
          if (!id) return;
          const target = document.getElementById(id);
          if (target) smoother.scrollTo(target, false, "top 108px");
        };
        document.addEventListener("focusin", focusVisibleControl);
        window.addEventListener("popstate", alignHash);
        trigger.ScrollTrigger.refresh();
        alignHash();
        cleanup = () => {
          cancelAnimationFrame(frame);
          document.removeEventListener("focusin", focusVisibleControl);
          window.removeEventListener("popstate", alignHash);
          unregister();
          smoother.kill();
          delete wrapper.dataset.smoothScroll;
        };
        loading = false;
      }).catch(() => { loading = false; });
    };

    const handleMedia = () => {
      if (!eligible.matches) { cleanup?.(); cleanup = undefined; }
      else activate();
    };
    eligible.addEventListener("change", handleMedia);
    activate();
    return () => {
      alive = false;
      eligible.removeEventListener("change", handleMedia);
      cleanup?.();
    };
  }, [wrapperRef, contentRef]);
}
