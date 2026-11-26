import type { PublicScrollDriver } from "../interfaces/common/marketing.interface";

let driver: PublicScrollDriver | undefined;

export function registerPublicScrollDriver(next: PublicScrollDriver) {
  driver = next;
  return () => { if (driver === next) driver = undefined; };
}

export function scrollPublicPage(target: HTMLElement | number) {
  if (typeof window === "undefined") return;
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (driver && !reduced) {
    driver.scrollTo(target);
    return;
  }
  if (typeof target === "number") {
    window.scrollTo({ top: target, behavior: reduced ? "instant" : "smooth" });
  } else {
    target.scrollIntoView({ behavior: reduced ? "instant" : "smooth", block: "start" });
  }
}
