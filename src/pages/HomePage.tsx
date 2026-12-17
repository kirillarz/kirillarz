import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type TransitionEvent,
} from "react";

import heroMinifigure from "../assets/hero-minifigure.webp";
import heroMinifigureAnimation from "../assets/hero-minifigure-animate-clean.webm";
import { AboutSection } from "./AboutSection";
import { ContactsSection } from "./ContactsSection";
import { HobbySection } from "./HobbySection";
import { PageNavigation, type NavigationSectionId } from "./MobileNavigation";
import styles from "./PageStyles";
import { ProjectsSection } from "./ProjectsSection";
import { SectionTransition } from "./SectionTransition";
import { SkillsSection } from "./SkillsSection";
import { usePageMotion } from "./usePageMotion";

const heroRoles = [
  "Product Manager",
  "Project Manager",
  "Backend Developer",
  "Business Analyst",
  "AI Product Builder",
  "Team Coordinator",
];

type HeroPhase = "playing" | "covering" | "revealing" | "unlocked";

const FLASH_START_SECONDS = 4;
const FLASH_COVER_MS = 220;
const TARGET_REVEAL_MS = 420;
const TRANSITION_FALLBACK_DELAY_MS = 120;
const PLAYBACK_SAFETY_TIMEOUT_MS = 5000;
const NAVIGATION_SECTION_IDS = new Set<NavigationSectionId>([
  "top",
  "about",
  "skills",
  "projects",
  "hobby",
  "contacts",
]);

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// This clip has a transparent corner and an opaque suit at its center.
// Some browsers decode VP9 but discard its alpha channel.
function hasTransparentBackground(video: HTMLVideoElement) {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 2;
    canvas.height = 1;
    const context = canvas.getContext("2d");
    if (!context) return false;

    context.drawImage(video, 0, 0, 1, 1, 0, 0, 1, 1);
    context.drawImage(video, video.videoWidth / 2, video.videoHeight / 2, 1, 1, 1, 0, 1, 1);
    const pixels = context.getImageData(0, 0, 2, 1).data;
    return pixels[3] === 0 && pixels[7] > 0;
  } catch {
    return false;
  }
}

function hasReachedFlashPoint(video: HTMLVideoElement) {
  return video.currentTime >= FLASH_START_SECONDS || video.ended;
}

function setSectionHash(sectionId: NavigationSectionId) {
  const nextHash = `#${sectionId}`;
  if (window.location.hash === nextHash) {
    window.history.replaceState(null, "", nextHash);
    return;
  }

  window.history.pushState(null, "", nextHash);
}

function runWithInstantScroll(action: () => void) {
  const root = document.documentElement;
  const previousBehavior = root.style.getPropertyValue("scroll-behavior");
  const previousPriority = root.style.getPropertyPriority("scroll-behavior");
  root.style.setProperty("scroll-behavior", "auto");

  try {
    action();
  } finally {
    if (previousBehavior) {
      root.style.setProperty("scroll-behavior", previousBehavior, previousPriority);
    } else {
      root.style.removeProperty("scroll-behavior");
    }
  }
}

function navigateToSection(sectionId: NavigationSectionId, behavior: ScrollBehavior) {
  const section = document.getElementById(sectionId);
  if (!section) {
    window.location.hash = sectionId;
    return;
  }

  if (behavior === "auto") {
    runWithInstantScroll(() => section.scrollIntoView({ behavior, block: "start" }));
  } else {
    section.scrollIntoView({ behavior, block: "start" });
  }
  setSectionHash(sectionId);
}

export function HomePage() {
  const [heroPhase, setHeroPhase] = useState<HeroPhase>("unlocked");
  const [isVideoVisible, setIsVideoVisible] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const heroPhaseRef = useRef<HeroPhase>(heroPhase);
  const isVideoUnavailableRef = useRef(false);
  const playAttempt = useRef(0);

  usePageMotion();

  const changeHeroPhase = useCallback((phase: HeroPhase) => {
    heroPhaseRef.current = phase;
    setHeroPhase(phase);
  }, []);

  const resetTransition = useCallback(() => {
    playAttempt.current += 1;
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.currentTime = 0;
    }

    setIsVideoVisible(false);
    changeHeroPhase("unlocked");
  }, [changeHeroPhase]);

  const revealAbout = useCallback(() => {
    if (heroPhaseRef.current !== "covering") return;

    navigateToSection("about", "auto");
    changeHeroPhase("revealing");
  }, [changeHeroPhase]);

  const fallBackToNavigation = useCallback(() => {
    isVideoUnavailableRef.current = true;
    resetTransition();
    navigateToSection("about", "auto");
  }, [resetTransition]);

  const startIntro = () => {
    if (heroPhaseRef.current !== "unlocked") return;

    if (prefersReducedMotion()) {
      navigateToSection("about", "auto");
      return;
    }

    const video = videoRef.current;
    if (isVideoUnavailableRef.current || !video || video.error) {
      fallBackToNavigation();
      return;
    }

    video.currentTime = 0;
    setIsVideoVisible(false);
    changeHeroPhase("playing");
    const attempt = ++playAttempt.current;

    try {
      void video.play().catch(() => {
        if (playAttempt.current === attempt && heroPhaseRef.current === "playing") fallBackToNavigation();
      });
    } catch {
      fallBackToNavigation();
    }
  };

  useLayoutEffect(() => {
    const sectionId = window.location.hash.slice(1) as NavigationSectionId;
    if (!NAVIGATION_SECTION_IDS.has(sectionId)) return;

    const animationFrameId = window.requestAnimationFrame(() => navigateToSection(sectionId, "auto"));
    return () => window.cancelAnimationFrame(animationFrameId);
  }, []);

  useEffect(() => {
    if (heroPhase !== "playing") return;

    let animationFrameId = 0;
    let frameVerified = false;
    const trackPlayback = () => {
      const video = videoRef.current;
      if (!video) {
        fallBackToNavigation();
        return;
      }

      // Playback can advance without a playing event. Never flash over a still poster.
      if (!frameVerified && video.currentTime > 0 && video.readyState === HTMLMediaElement.HAVE_NOTHING) {
        fallBackToNavigation();
        return;
      }
      if (!frameVerified && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.currentTime > 0) {
        if (hasReachedFlashPoint(video) || !hasTransparentBackground(video)) {
          fallBackToNavigation();
          return;
        }
        frameVerified = true;
        setIsVideoVisible(true);
      }

      if (frameVerified && hasReachedFlashPoint(video)) {
        changeHeroPhase("covering");
        return;
      }

      animationFrameId = window.requestAnimationFrame(trackPlayback);
    };

    animationFrameId = window.requestAnimationFrame(trackPlayback);
    const safetyTimeoutId = window.setTimeout(() => {
      if (heroPhaseRef.current !== "playing") return;

      const video = videoRef.current;
      if (frameVerified && video && hasReachedFlashPoint(video)) {
        changeHeroPhase("covering");
      } else {
        fallBackToNavigation();
      }
    }, PLAYBACK_SAFETY_TIMEOUT_MS);
    return () => {
      window.cancelAnimationFrame(animationFrameId);
      window.clearTimeout(safetyTimeoutId);
    };
  }, [changeHeroPhase, fallBackToNavigation, heroPhase]);

  useEffect(() => {
    if (heroPhase !== "covering") return;

    const timeoutId = window.setTimeout(revealAbout, FLASH_COVER_MS + TRANSITION_FALLBACK_DELAY_MS);
    return () => window.clearTimeout(timeoutId);
  }, [heroPhase, revealAbout]);

  useEffect(() => {
    if (heroPhase !== "revealing") return;

    const timeoutId = window.setTimeout(resetTransition, TARGET_REVEAL_MS + TRANSITION_FALLBACK_DELAY_MS);
    return () => window.clearTimeout(timeoutId);
  }, [heroPhase, resetTransition]);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handleMotionPreferenceChange = () => {
      if (!mediaQuery.matches) return;
      const phase = heroPhaseRef.current;
      if (phase === "unlocked") return;
      resetTransition();
      if (phase !== "revealing") navigateToSection("about", "auto");
    };

    mediaQuery.addEventListener("change", handleMotionPreferenceChange);
    return () => mediaQuery.removeEventListener("change", handleMotionPreferenceChange);
  }, [resetTransition]);

  const cancelIntro = useCallback(() => {
    if (heroPhaseRef.current !== "unlocked") resetTransition();
  }, [resetTransition]);

  useEffect(() => {
    const video = videoRef.current;
    window.addEventListener("hashchange", cancelIntro);
    return () => {
      window.removeEventListener("hashchange", cancelIntro);
      video?.pause();
    };
  }, [cancelIntro]);

  const handleCtaClick = (event: ReactMouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) {
      return;
    }
    event.preventDefault();
    startIntro();
  };

  const handleVideoError = () => {
    if (heroPhaseRef.current === "playing") fallBackToNavigation();
  };

  const handleOverlayTransitionEnd = (event: TransitionEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || event.propertyName !== "opacity") return;

    if (heroPhaseRef.current === "covering") {
      revealAbout();
    } else if (heroPhaseRef.current === "revealing") {
      resetTransition();
    }
  };

  const isTransitioning = heroPhase === "playing" || heroPhase === "covering" || heroPhase === "revealing";

  return (
    <main className={`${styles.page} ${styles.homePage}`} data-hero-phase={heroPhase}>
      <PageNavigation onNavigate={cancelIntro} />
      <section
        id="top"
        className={styles.homeHero}
        aria-labelledby="home-title"
      >
        <div className={styles.heroVisual}>
          <div className={styles.heroImageFrame}>
            <img
              className={`${styles.heroMedia} ${styles.heroImage} ${isVideoVisible ? styles.heroImageHidden : ""}`}
              src={heroMinifigure}
              width="768"
              height="1316"
              decoding="async"
              fetchPriority="high"
              alt="Стилизованная конструкторная минифигурка Кирилла в костюме"
            />
            <video
              className={`${styles.heroMedia} ${styles.heroVideo} ${isVideoVisible ? styles.heroVideoVisible : ""}`}
              ref={videoRef}
              src={heroMinifigureAnimation}
              muted
              playsInline
              preload="auto"
              aria-hidden="true"
              data-testid="hero-animation"
              onError={handleVideoError}
            />
          </div>
        </div>

        <div className={styles.heroContent}>
          <h1 id="home-title">Кирилл Арзамасцев</h1>
          <p className={styles.heroDescription}>
            Студент, который совмещает разработку, управление и организацию. Умеет превращать идеи в работающие
            проекты, координировать команду, общаться с заказчиком и защищать результат.
          </p>

          <div
            className={styles.roleMarquee}
            data-continuous-motion=""
            data-testid="hero-role-marquee"
          >
            <span className={styles.srOnly}>Роли: {heroRoles.join(", ")}</span>
            <div className={styles.roleTrack} data-testid="hero-role-track" aria-hidden="true">
              {["primary", "duplicate"].map((group) => (
                <div className={styles.roleGroup} data-role-group={group} key={group}>
                  {heroRoles.map((role) => (
                    <span className={styles.rolePill} key={`${group}-${role}`}>
                      {role}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>

          <div className={styles.actions}>
            <a
              className={styles.primaryLink}
              href="#about"
              aria-busy={isTransitioning}
              aria-disabled={isTransitioning || undefined}
              onClick={handleCtaClick}
            >
              Узнать обо мне
              <span className={styles.heroCtaArrow} aria-hidden="true">↓</span>
            </a>
          </div>
        </div>
      </section>

      <div>
        <AboutSection />
        <SectionTransition id="about-skills" variant="brick-wipe" palette="dark" />
        <SkillsSection />
        <SectionTransition id="skills-projects" variant="brick-wipe" palette="light" direction="reverse" />
        <ProjectsSection />
        <SectionTransition id="projects-hobby" variant="scatter" palette="hobby" />
        <HobbySection />
        <SectionTransition id="hobby-contacts" variant="brick-wipe" palette="night" compact />
        <ContactsSection />
      </div>
      <div
        className={`${styles.heroFlashOverlay} ${
          heroPhase === "covering"
            ? styles.heroFlashOverlayCovering
            : heroPhase === "revealing"
              ? styles.heroFlashOverlayRevealing
              : ""
        }`}
        data-testid="hero-flash-overlay"
        data-transition-phase={heroPhase}
        aria-hidden="true"
        onTransitionEnd={handleOverlayTransitionEnd}
      />
    </main>
  );
}
