import type { gsap as Gsap } from "gsap";
import type { ScrollTrigger } from "gsap/ScrollTrigger";
import type { ScrollSmoother } from "gsap/ScrollSmoother";

export type ExampleKind = "tickets" | "products" | "documents";
export type SetupStepKind = "import" | "configure" | "test" | "connect";
export type WalkthroughKind = SetupStepKind | "overview";
export type WalkthroughState = "loading" | "playing" | "paused" | "finished" | "static";
export type MotionEngine = typeof Gsap;
export type TriggerEngine = typeof ScrollTrigger;
export type SmootherEngine = typeof ScrollSmoother;
export type MarketingTimeline = ReturnType<MotionEngine["timeline"]>;
