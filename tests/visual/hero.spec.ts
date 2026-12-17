import {
  artifactsDir,
  expectImagesReady,
  captureScreenshot,
  expect,
  test,
} from "./helpers";
test("home renders on desktop and mobile", async ({ page }) => {
  await page.setViewportSize({ width: 1680, height: 838 });
  await page.goto("/");
  await expect(page.locator("h1")).toBeVisible();
  await expect(page.getByRole("link", { name: /Узнать обо мне/ })).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://kirillarz.ru/");
  await expect(page.locator('link[rel="icon"][type="image/png"]')).toHaveAttribute("href", "/favicon.png");
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", "https://kirillarz.ru/");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    "https://kirillarz.ru/og/kirill-arzamastsev.jpg",
  );
  await expectImagesReady(page.locator("section").first());
  await captureScreenshot(page, `${artifactsDir}/home-desktop-reference-viewport.png`);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.locator("h1")).toBeVisible();
  await expect(page.getByRole("link", { name: /Узнать обо мне/ })).toBeVisible();
  await expectImagesReady(page.locator("section").first());
  await captureScreenshot(page, `${artifactsDir}/home-desktop.png`);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator("h1")).toBeVisible();
  await expect(page.getByRole("link", { name: /Узнать обо мне/ })).toHaveAttribute("href", "#about");
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    .toBe(true);
  await expectImagesReady(page.locator("section").first());
  await captureScreenshot(page, `${artifactsDir}/home-mobile.png`);

  const mobileCta = page.getByRole("link", { name: /Узнать обо мне/ });
  await expect
    .poll(async () => {
      const box = await mobileCta.boundingBox();
      return box !== null && box.y >= 0 && box.y + box.height <= 844;
    })
    .toBe(true);

  for (const viewport of [
    { width: 320, height: 568, name: "compact" },
    { width: 430, height: 932, name: "large" },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await expect(page.locator("h1")).toBeVisible();
    await expect(mobileCta).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
      .toBe(true);
    await captureScreenshot(page, `${artifactsDir}/home-mobile-${viewport.name}.png`);
  }
});

test("hero media frame reaches About even when the text exceeds the viewport", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [[1280, 600], [1024, 768], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    const gap = await page.getByTestId("hero-animation").evaluate((video) => {
      const frame = video.parentElement!.getBoundingClientRect();
      return document.getElementById("about")!.getBoundingClientRect().top - frame.bottom;
    });
    expect(Math.abs(gap)).toBeLessThan(1);
  }
});

test("first desktop visit allows normal mouse and keyboard scrolling and focus", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const video = page.getByTestId("hero-animation");

  await expect(video).toHaveJSProperty("paused", true);
  await page.mouse.wheel(0, 1100);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(900);
  await page.reload();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.keyboard.press("PageDown");
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(400);

  const aboutControl = page.locator("#about button").first();
  await aboutControl.evaluate((element) => element.focus());
  await expect(aboutControl).toBeFocused();
  await expect(video).toHaveJSProperty("paused", true);
});

test("first mobile visit with cookie notice does not cancel a swipe or block menu navigation", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Только необходимые" })).toBeVisible();

    const swipeAllowed = await page.locator("#top").evaluate((target) => {
      const touch = (clientY: number) => new Touch({ identifier: 1, target, clientX: 190, clientY });
      target.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, cancelable: true, touches: [touch(450)] }));
      const allowed = target.dispatchEvent(
        new TouchEvent("touchmove", { bubbles: true, cancelable: true, touches: [touch(100)] }),
      );
      target.dispatchEvent(new TouchEvent("touchend", { bubbles: true, changedTouches: [touch(100)] }));
      return allowed;
    });
    expect(swipeAllowed).toBe(true);
    await captureScreenshot(page, `${artifactsDir}/home-mobile-cookie-notice.png`);
    await page.evaluate(() => window.scrollTo({ top: 1000, behavior: "instant" }));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);

    const nav = page.getByRole("navigation", { name: "Навигация по странице" });
    await nav.getByRole("button", { name: /Меню/ }).tap();
    await nav.getByRole("link", { name: "Проекты" }).tap();
    await expect(page).toHaveURL(/#projects$/);
    await expect(page.getByTestId("hero-animation")).toHaveJSProperty("paused", true);
  } finally {
    await context.close();
  }
});

test("menu anchors and browser history work on the first visit without playing the scene", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Навигация по странице" });
  await nav.getByRole("link", { name: "Обо мне", exact: true }).click();
  await expect(page).toHaveURL(/#about$/);
  await nav.getByRole("link", { name: "Проекты", exact: true }).click();
  await expect(page).toHaveURL(/#projects$/);
  await page.goBack();
  await expect(page).toHaveURL(/#about$/);
  await expect(page.getByTestId("hero-animation")).toHaveJSProperty("paused", true);
});

test("a cold visit to the projects anchor does not play the scene", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/#projects");
  await expect.poll(() => page.locator("#projects").evaluate((el) => Math.abs(el.getBoundingClientRect().top)))
    .toBeLessThanOrEqual(100);
  await expect(page.getByTestId("hero-animation")).toHaveJSProperty("paused", true);
});

test("the original link plays the intro, flashes, and reveals About without an extra button", async ({ page }) => {
  await page.setViewportSize({ width: 1680, height: 838 });
  await page.goto("/");
  const cta = page.getByRole("link", { name: /Узнать обо мне/ });
  const video = page.getByTestId("hero-animation");
  const overlay = page.getByTestId("hero-flash-overlay");
  await expect(page.getByRole("button", { name: "Запустить сцену" })).toHaveCount(0);
  await expect(video).toHaveJSProperty("paused", true);
  await expect(overlay).toHaveAttribute("data-transition-phase", "unlocked");

  await cta.click();
  await expect(video).toHaveJSProperty("paused", false);
  await expect(video).toHaveCSS("opacity", "1");
  await expect(overlay).toHaveAttribute("data-transition-phase", "playing");
  await expect(page).not.toHaveURL(/#about$/);

  await video.evaluate((element: HTMLVideoElement) => { element.currentTime = 4.01; });
  await expect(overlay).toHaveAttribute("data-transition-phase", "covering");
  await expect(overlay).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(page).toHaveURL(/#about$/);
  await expect(overlay).toHaveAttribute("data-transition-phase", "unlocked");
  await expect(video).toHaveJSProperty("paused", true);
  await expect.poll(() => page.locator("#about").evaluate((el) => Math.abs(el.getBoundingClientRect().top)))
    .toBeLessThanOrEqual(1);
  await captureScreenshot(page, `${artifactsDir}/about-after-cta-desktop.png`);
});

test("explicit menu navigation takes precedence over a playing intro even with the same hash", async ({ page }) => {
  await page.setViewportSize({ width: 1680, height: 838 });
  await page.goto("/#projects");
  await page.getByRole("link", { name: /Узнать обо мне/ }).click();
  const video = page.getByTestId("hero-animation");
  await expect(video).toHaveJSProperty("paused", false);
  await page.getByRole("navigation").getByRole("link", { name: "Проекты", exact: true }).click();
  await expect(page).toHaveURL(/#projects$/);
  await expect(video).toHaveJSProperty("paused", true);
  await expect(page.getByTestId("hero-flash-overlay")).toHaveAttribute("data-transition-phase", "unlocked");
});

test("reduced motion skips the video and flash but the original link still opens About", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("link", { name: /Узнать обо мне/ }).click();
  await expect(page).toHaveURL(/#about$/);
  await expect(page.getByTestId("hero-flash-overlay")).toHaveCSS("display", "none");
  await expect(page.getByTestId("hero-animation")).toHaveJSProperty("paused", true);
  await expect.poll(() => page.locator("#about").evaluate((el) => Math.abs(el.getBoundingClientRect().top)))
    .toBeLessThanOrEqual(1);
  await captureScreenshot(page, `${artifactsDir}/about-after-cta-mobile.png`);
});

test("a missing animation falls back to the original destination", async ({ page }) => {
  await page.route(/hero-minifigure-animate-clean[^/]*\.webm$/, (route) => route.abort());
  await page.goto("/");
  await page.getByRole("link", { name: /Узнать обо мне/ }).click();
  await expect(page).toHaveURL(/#about$/);
  await expect(page.getByTestId("hero-flash-overlay")).toHaveAttribute("data-transition-phase", "unlocked");
  await expect(page.getByTestId("hero-animation")).toHaveJSProperty("paused", true);
});

for (const failure of ["play rejected", "opaque video"] as const) {
  test(`hero keeps the poster and opens About when ${failure}`, async ({ page }) => {
    await page.addInitScript((reason) => {
      if (reason === "play rejected") {
        HTMLMediaElement.prototype.play = () => Promise.reject(new Error("Playback blocked"));
      } else {
        const read = CanvasRenderingContext2D.prototype.getImageData;
        CanvasRenderingContext2D.prototype.getImageData = function (...args) {
          const pixels = read.apply(this, args);
          pixels.data[3] = 255;
          return pixels;
        };
      }
    }, failure);
    await page.goto("/");
    await page.getByRole("link", { name: /Узнать обо мне/ }).click();
    await expect(page).toHaveURL(/#about$/);
    await expect(page.getByTestId("hero-animation")).toHaveCSS("opacity", "0");
    await expect(page.getByAltText(/минифигурка Кирилла в костюме/)).toHaveCSS("opacity", "1");
    await expect(page.getByTestId("hero-flash-overlay")).toHaveAttribute("data-transition-phase", "unlocked");
  });
}

test("a second click keeps playback running and switching to reduced motion skips the flash", async ({ page }) => {
  await page.goto("/");
  const cta = page.getByRole("link", { name: /Узнать обо мне/ });
  const video = page.getByTestId("hero-animation");
  await cta.click();
  const time = () => video.evaluate((element: HTMLVideoElement) => element.currentTime);
  await expect.poll(time).toBeGreaterThan(0.5);
  // A normal Playwright click waits for aria-disabled to clear and starts a new intro.
  await expect(cta).toHaveAttribute("aria-disabled", "true");
  await cta.click({ force: true });
  expect(await time()).toBeGreaterThan(0.5);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page).toHaveURL(/#about$/);
  await expect(video).toHaveJSProperty("paused", true);
  await expect(page.getByTestId("hero-flash-overlay")).toHaveAttribute("data-transition-phase", "unlocked");
});

test("hero role marquee loops continuously and respects reduced motion", async ({ page }) => {
  const roles = [
    "Product Manager",
    "Project Manager",
    "Backend Developer",
    "Business Analyst",
    "AI Product Builder",
    "Team Coordinator",
  ];

  await page.setViewportSize({ width: 1680, height: 838 });
  await page.goto("/");

  const marquee = page.getByTestId("hero-role-marquee");
  const track = page.getByTestId("hero-role-track");
  const primaryGroup = marquee.locator('[data-role-group="primary"]');
  const duplicateGroup = marquee.locator('[data-role-group="duplicate"]');

  await expect(marquee.locator("[data-role-group]")).toHaveCount(2);
  for (const role of roles) {
    await expect(primaryGroup.getByText(role, { exact: true })).toHaveCount(1);
    await expect(duplicateGroup.getByText(role, { exact: true })).toHaveCount(1);
  }

  await expect(track).toHaveCSS("animation-duration", "30s");
  await expect(track).toHaveCSS("animation-timing-function", "linear");
  await expect(track).toHaveCSS("animation-iteration-count", "infinite");
  await expect(track).toHaveCSS("animation-direction", "normal");
  for (const group of [primaryGroup, duplicateGroup]) {
    const separatorStyles = await group
      .locator("span")
      .last()
      .evaluate((element) => {
        const styles = window.getComputedStyle(element, "::after");
        return { display: styles.display, height: styles.height, width: styles.width };
      });
    expect(separatorStyles).toEqual({ display: "block", height: "4px", width: "4px" });
  }
  const bottomClearance = await marquee.evaluate((element) => {
    const pill = element.querySelector('[data-role-group="primary"] span');
    if (!(pill instanceof HTMLElement)) return 0;
    return element.getBoundingClientRect().bottom - pill.getBoundingClientRect().bottom;
  });
  expect(bottomClearance).toBeGreaterThanOrEqual(1);
  const keyframeTransforms = await track.evaluate((element) => {
    const animation = element.getAnimations()[0];
    return animation?.effect?.getKeyframes().map((keyframe) => String(keyframe.transform ?? "")) ?? [];
  });
  expect(keyframeTransforms.at(-1)).toContain("-50%");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();

  await expect(track).toHaveCSS("animation-name", "none");
  await expect(duplicateGroup).toHaveCSS("display", "none");
  const reducedMotionSeparatorDisplay = await primaryGroup
    .locator("span")
    .last()
    .evaluate((element) => window.getComputedStyle(element, "::after").display);
  expect(reducedMotionSeparatorDisplay).toBe("none");
  await expect(marquee).toHaveCSS("overflow-x", "auto");
  await expect.poll(() => marquee.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    .toBe(true);
});
