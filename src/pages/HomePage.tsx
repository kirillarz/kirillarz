import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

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

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const PLAYBACK_TIMEOUT_MS = 15_000;
const NAVIGATION_SECTION_IDS = new Set<NavigationSectionId>(["top", "about", "skills", "projects", "hobby", "contacts"]);

function prefersReducedMotion() {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function subscribeToMotionPreference(onChange: () => void) {
  const preference = window.matchMedia(REDUCED_MOTION_QUERY);
  preference.addEventListener("change", onChange);
  return () => preference.removeEventListener("change", onChange);
}

export function HomePage() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isVideoVisible, setIsVideoVisible] = useState(false);
  const [playbackFailed, setPlaybackFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const playAttempt = useRef(0);
  const reducedMotion = useSyncExternalStore(subscribeToMotionPreference, prefersReducedMotion);
  usePageMotion();

  useLayoutEffect(() => {
    const sectionId = window.location.hash.slice(1) as NavigationSectionId;
    if (!NAVIGATION_SECTION_IDS.has(sectionId)) return;
    const frame = window.requestAnimationFrame(() =>
      document.getElementById(sectionId)?.scrollIntoView({ behavior: "instant", block: "start" }),
    );
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const stopScene = useCallback((failed = false) => {
    playAttempt.current += 1;
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.currentTime = 0;
    }
    setIsPlaying(false);
    setIsVideoVisible(false);
    setPlaybackFailed(failed);
  }, []);

  useEffect(() => {
    if (!isPlaying) return;
    const video = videoRef.current;
    const timer = window.setTimeout(() => stopScene(true), PLAYBACK_TIMEOUT_MS);
    return () => {
      window.clearTimeout(timer);
      video?.pause();
    };
  }, [isPlaying, stopScene]);

  useEffect(() => {
    if (!isPlaying) return;
    const onHashChange = () => stopScene();
    const preference = window.matchMedia(REDUCED_MOTION_QUERY);
    const onMotionChange = () => {
      if (preference.matches) stopScene();
    };
    window.addEventListener("hashchange", onHashChange);
    preference.addEventListener("change", onMotionChange);
    return () => {
      window.removeEventListener("hashchange", onHashChange);
      preference.removeEventListener("change", onMotionChange);
    };
  }, [isPlaying, stopScene]);

  const startScene = () => {
    const video = videoRef.current;
    if (!video || isPlaying || prefersReducedMotion()) return;
    const attempt = ++playAttempt.current;
    setPlaybackFailed(false);
    setIsPlaying(true);
    if (video.error) video.load();
    video.currentTime = 0;
    void video.play().catch(() => {
      if (playAttempt.current === attempt) stopScene(true);
    });
  };

  return (
    <main className={`${styles.page} ${styles.homePage}`} data-hero-phase={isPlaying ? "playing" : "idle"}>
      <PageNavigation />
      <section
        id="top"
        className={styles.homeHero}
        aria-labelledby="home-title"
      >
        <div className={styles.heroVisual}>
          <div className={styles.heroImageFrame}>
            <img
              className={`${styles.heroMedia} ${styles.heroImage} ${isVideoVisible && !reducedMotion ? styles.heroImageHidden : ""}`}
              src={heroMinifigure}
              width="768"
              height="1315"
              decoding="async"
              fetchPriority="high"
              alt="Стилизованная конструкторная минифигурка Кирилла в костюме"
            />
            <video
              className={`${styles.heroMedia} ${styles.heroVideo} ${isVideoVisible && !reducedMotion ? styles.heroVideoVisible : ""}`}
              ref={videoRef}
              src={heroMinifigureAnimation}
              muted
              playsInline
              preload="none"
              aria-hidden="true"
              data-testid="hero-animation"
              onPlaying={() => {
                if (isPlaying && !prefersReducedMotion()) setIsVideoVisible(true);
              }}
              onEnded={() => stopScene()}
              onError={() => {
                if (isPlaying) stopScene(true);
              }}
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
            <a className={styles.primaryLink} href="#about">
              Узнать обо мне
              <span className={styles.heroCtaArrow} aria-hidden="true">↓</span>
            </a>
            {!reducedMotion && (
              <button
                type="button"
                className={styles.heroSceneButton}
                onClick={isPlaying ? () => stopScene() : startScene}
              >
                {isPlaying ? "Остановить сцену" : "Запустить сцену"}
              </button>
            )}
            {playbackFailed && <p className={styles.heroSceneStatus} role="status">Не удалось запустить сцену.</p>}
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
    </main>
  );
}
