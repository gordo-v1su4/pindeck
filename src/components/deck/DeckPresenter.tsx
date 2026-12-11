import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { cn } from "./utils/cn";

export type PresenterFx = "parallax" | "snap" | "kinetic" | "dolly" | "sequence";

export type PresenterSlide = {
  key: string;
  label: string;
  node: ReactNode;
};

type DeckPresenterProps = {
  title: string;
  slides: PresenterSlide[];
  fx: PresenterFx;
  accent: string;
  background: string;
  onClose: () => void;
};

type Gsap = typeof import("gsap").gsap;

const TOP_BAR_HEIGHT = 56;
/** Slides render at full viewport width with a 16:9 height (`56.25vw`). */
const SLIDE_ASPECT = 9 / 16;
const COPY_SELECTOR = "h1, h2, h3, p, blockquote";
const MEDIA_SELECTOR = "img, video";

const FX_TIMING: Record<PresenterFx, { duration: number; ease: string }> = {
  parallax: { duration: 1.05, ease: "power3.inOut" },
  snap: { duration: 0.6, ease: "expo.inOut" },
  kinetic: { duration: 0.9, ease: "power4.inOut" },
  dolly: { duration: 1.15, ease: "power2.inOut" },
  sequence: { duration: 0.95, ease: "power3.inOut" },
};

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Full-screen deck presenter. Frames travel on an eased GSAP tween instead of
 * CSS scroll-snap, so wheel, keys, swipes and the rail all glide from one
 * frame to the next. Each arrival plays a short entry: media settles from a
 * slight push-in and copy rises in, styled by the deck's FX setting.
 */
export function DeckPresenter({
  title,
  slides,
  fx,
  accent,
  background,
  onClose,
}: DeckPresenterProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const frameRefs = useRef<Array<HTMLDivElement | null>>([]);
  const gsapRef = useRef<Gsap | null>(null);
  const activeRef = useRef(0);
  const animatingRef = useRef(false);
  const wheelLockRef = useRef(0);
  const touchStartRef = useRef<number | null>(null);

  const [active, setActive] = useState(0);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window === "undefined" ? 1440 : window.innerWidth,
    height: typeof window === "undefined" ? 900 : window.innerHeight,
  }));

  const stageHeight = Math.max(1, viewport.height - TOP_BAR_HEIGHT);
  const naturalSlideHeight = viewport.width * SLIDE_ASPECT;
  const slideScale = Math.min(1, stageHeight / naturalSlideHeight);
  const reduced = prefersReducedMotion();

  useEffect(() => {
    const onResize = () =>
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Keep the track parked on the active frame when the window resizes. A
  // transition in flight targets the old frame height, so stop it first and
  // reset what it was animating.
  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const gsap = gsapRef.current;
    const y = -activeRef.current * stageHeight;
    if (gsap) {
      gsap.killTweensOf(track);
      const inners = frameRefs.current
        .map((frame) => frame?.querySelector<HTMLElement>("[data-frame-inner]"))
        .filter((inner): inner is HTMLElement => Boolean(inner));
      if (inners.length > 0) {
        gsap.killTweensOf(inners);
        gsap.set(inners, { clearProps: "transform,opacity,visibility,filter" });
      }
      animatingRef.current = false;
      gsap.set(track, { y });
    } else {
      track.style.transform = `translate3d(0, ${y}px, 0)`;
    }
  }, [stageHeight]);

  const playEntry = useCallback(
    (index: number, delay: number) => {
      const gsap = gsapRef.current;
      const frame = frameRefs.current[index];
      if (!gsap || !frame || reduced) return;

      const copy = Array.from(frame.querySelectorAll<HTMLElement>(COPY_SELECTOR));
      const media = Array.from(frame.querySelectorAll<HTMLElement>(MEDIA_SELECTOR));

      gsap.killTweensOf([...copy, ...media]);

      if (media.length > 0) {
        if (fx === "sequence") {
          gsap.fromTo(
            media,
            { clipPath: "inset(0 0 100% 0)", scale: 1.06 },
            {
              clipPath: "inset(0 0 0% 0)",
              scale: 1,
              duration: 1.1,
              ease: "power3.out",
              stagger: 0.12,
              delay,
              clearProps: "clipPath",
            },
          );
        } else {
          gsap.fromTo(
            media,
            {
              scale: fx === "dolly" ? 1.16 : 1.08,
              autoAlpha: 0.55,
              filter: "blur(6px)",
            },
            {
              scale: 1,
              autoAlpha: 1,
              filter: "blur(0px)",
              duration: fx === "snap" ? 0.7 : 1.5,
              ease: "power2.out",
              stagger: 0.06,
              delay: delay * 0.6,
              clearProps: "filter",
            },
          );
        }
      }

      if (copy.length > 0) {
        const kinetic = fx === "kinetic";
        gsap.fromTo(
          copy,
          {
            autoAlpha: 0,
            y: kinetic ? 64 : 26,
            skewY: kinetic ? 4 : 0,
          },
          {
            autoAlpha: 1,
            y: 0,
            skewY: 0,
            duration: kinetic ? 0.9 : 0.75,
            ease: kinetic ? "expo.out" : "power3.out",
            stagger: kinetic ? 0.08 : 0.055,
            delay: delay + 0.12,
          },
        );
      }

      const video = frame.querySelector("video");
      if (video) {
        video.currentTime = 0;
        void video.play().catch(() => undefined);
      }
    },
    [fx, reduced],
  );

  // Load GSAP once and play the first frame's entry.
  useEffect(() => {
    let cancelled = false;
    const stage = stageRef.current;
    void import("gsap").then(({ gsap }) => {
      if (cancelled) return;
      gsapRef.current = gsap;
      if (trackRef.current) {
        gsap.set(trackRef.current, { y: -activeRef.current * stageHeight });
      }
      playEntry(activeRef.current, 0.15);
    });
    return () => {
      cancelled = true;
      const gsap = gsapRef.current;
      if (gsap && stage) {
        gsap.killTweensOf(stage.querySelectorAll("*"));
      }
    };
    // Only on mount: later frames animate through goTo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const goTo = useCallback(
    (target: number) => {
      const next = Math.max(0, Math.min(slides.length - 1, target));
      const current = activeRef.current;
      if (next === current || animatingRef.current) return;

      const gsap = gsapRef.current;
      const track = trackRef.current;
      activeRef.current = next;
      setActive(next);

      if (!gsap || !track || reduced) {
        if (track) {
          track.style.transform = `translate3d(0, ${-next * stageHeight}px, 0)`;
        }
        return;
      }

      animatingRef.current = true;
      const direction = next > current ? 1 : -1;
      const { duration, ease } = FX_TIMING[fx];
      const outgoing = frameRefs.current[current];
      const incoming = frameRefs.current[next];
      const outgoingInner = outgoing?.querySelector<HTMLElement>("[data-frame-inner]");
      const incomingInner = incoming?.querySelector<HTMLElement>("[data-frame-inner]");

      const timeline = gsap.timeline({
        onComplete: () => {
          animatingRef.current = false;
          if (outgoingInner) {
            gsap.set(outgoingInner, {
              clearProps: "transform,opacity,visibility,filter",
            });
          }
        },
      });

      timeline.to(track, { y: -next * stageHeight, duration, ease }, 0);

      if (fx === "parallax" && outgoingInner && incomingInner) {
        // Frames drift against the travel so the cut reads as depth.
        timeline.to(
          outgoingInner,
          { yPercent: direction * 22, autoAlpha: 0.35, duration, ease },
          0,
        );
        timeline.fromTo(
          incomingInner,
          { yPercent: -direction * 22 },
          { yPercent: 0, duration, ease },
          0,
        );
      } else if (fx === "dolly" && outgoingInner && incomingInner) {
        timeline.to(
          outgoingInner,
          { scale: 0.9, autoAlpha: 0.25, duration, ease },
          0,
        );
        timeline.fromTo(
          incomingInner,
          { scale: 1.12, autoAlpha: 0.6 },
          { scale: 1, autoAlpha: 1, duration, ease },
          0,
        );
      } else if (outgoingInner) {
        timeline.to(
          outgoingInner,
          { autoAlpha: 0.4, duration: duration * 0.8, ease },
          0,
        );
      }

      playEntry(next, duration * 0.45);
    },
    [fx, playEntry, reduced, slides.length, stageHeight],
  );

  // Keyboard: arrows, page keys, space, home/end, escape.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) {
        return;
      }
      switch (event.key) {
        case "ArrowDown":
        case "ArrowRight":
        case "PageDown":
        case " ":
          event.preventDefault();
          goTo(activeRef.current + 1);
          break;
        case "ArrowUp":
        case "ArrowLeft":
        case "PageUp":
          event.preventDefault();
          goTo(activeRef.current - 1);
          break;
        case "Home":
          event.preventDefault();
          goTo(0);
          break;
        case "End":
          event.preventDefault();
          goTo(slides.length - 1);
          break;
        case "Escape":
          event.preventDefault();
          onClose();
          break;
        default:
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goTo, onClose, slides.length]);

  // Wheel / trackpad: one gesture moves one frame; momentum tails are ignored.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const now = performance.now();
      if (animatingRef.current || now < wheelLockRef.current) {
        wheelLockRef.current = now + 160;
        return;
      }
      const delta =
        Math.abs(event.deltaY) >= Math.abs(event.deltaX)
          ? event.deltaY
          : event.deltaX;
      if (Math.abs(delta) < 12) return;
      wheelLockRef.current = now + 420;
      goTo(activeRef.current + (delta > 0 ? 1 : -1));
    };
    stage.addEventListener("wheel", onWheel, { passive: false });
    return () => stage.removeEventListener("wheel", onWheel);
  }, [goTo]);

  // Lock page scroll while presenting.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const progress = slides.length > 1 ? active / (slides.length - 1) : 1;

  return (
    <div
      className="deck-presenter fixed inset-0 z-[120] flex flex-col bg-black text-white"
      role="dialog"
      aria-modal="true"
      aria-label={`${title} presentation`}
    >
      <header
        className="relative z-20 flex shrink-0 items-center gap-4 border-b border-white/[0.07] bg-black/80 px-5 backdrop-blur-md sm:px-7"
        style={{ height: TOP_BAR_HEIGHT }}
      >
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[9px] uppercase tracking-[0.3em] text-white/38">
            Live presentation
          </p>
          <h3 className="truncate text-[15px] font-semibold tracking-[-0.01em] text-white/90">
            {title}
          </h3>
        </div>
        <span className="hidden font-mono text-[10px] uppercase tracking-[0.24em] text-white/45 sm:inline">
          {slides[active]?.label}
        </span>
        <span className="font-mono text-[11px] tabular-nums tracking-[0.12em] text-white/70">
          {String(active + 1).padStart(2, "0")}
          <span className="text-white/30"> / {String(slides.length).padStart(2, "0")}</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          className="rounded-[4px] border border-white/12 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-white/70 transition-colors hover:border-white/25 hover:text-white"
        >
          Close
          <span className="ml-2 hidden text-white/35 sm:inline">Esc</span>
        </button>
        <div
          className="absolute inset-x-0 bottom-0 h-px origin-left bg-white/[0.06]"
          aria-hidden
        >
          <div
            className="h-full origin-left transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ backgroundColor: accent, transform: `scaleX(${progress})` }}
          />
        </div>
      </header>

      <div
        ref={stageRef}
        className="relative min-h-0 flex-1 overflow-hidden"
        onTouchStart={(event) => {
          touchStartRef.current = event.touches[0]?.clientY ?? null;
        }}
        onTouchEnd={(event) => {
          const start = touchStartRef.current;
          const end = event.changedTouches[0]?.clientY;
          touchStartRef.current = null;
          if (start == null || end == null) return;
          const delta = start - end;
          if (Math.abs(delta) > 48) {
            goTo(activeRef.current + (delta > 0 ? 1 : -1));
          }
        }}
      >
        <div ref={trackRef} className="will-change-transform">
          {slides.map((slide, index) => (
            <div
              key={slide.key}
              ref={(node) => {
                frameRefs.current[index] = node;
              }}
              className="deck-presenter-frame relative flex w-full items-center justify-center overflow-hidden"
              style={{ height: stageHeight, backgroundColor: background }}
              aria-hidden={index !== active}
            >
              <div data-frame-inner className="w-full will-change-transform">
                <div
                  style={{
                    width: "100vw",
                    transform: slideScale < 1 ? `scale(${slideScale})` : undefined,
                    transformOrigin: "center center",
                  }}
                >
                  {slide.node}
                </div>
              </div>
            </div>
          ))}
        </div>

        <nav
          className="absolute right-4 top-1/2 z-10 flex -translate-y-1/2 flex-col gap-2 sm:right-6"
          aria-label="Slides"
        >
          {slides.map((slide, index) => (
            <button
              key={`${slide.key}-dot`}
              type="button"
              onClick={() => goTo(index)}
              className="group flex items-center justify-end gap-3 py-0.5"
              aria-label={`Go to ${slide.label}`}
              aria-current={index === active ? "step" : undefined}
            >
              <span className="pointer-events-none font-mono text-[9px] uppercase tracking-[0.22em] text-white/0 transition-colors duration-300 group-hover:text-white/60">
                {slide.label}
              </span>
              <span
                className={cn(
                  "block h-[3px] rounded-full transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]",
                  index === active ? "w-6" : "w-2.5 bg-white/25 group-hover:bg-white/55",
                )}
                style={index === active ? { backgroundColor: accent } : undefined}
              />
            </button>
          ))}
        </nav>

        <div className="pointer-events-none absolute bottom-5 left-1/2 z-10 hidden -translate-x-1/2 font-mono text-[9px] uppercase tracking-[0.28em] text-white/28 md:block">
          Scroll · Arrow keys · Esc to exit
        </div>
      </div>
    </div>
  );
}
