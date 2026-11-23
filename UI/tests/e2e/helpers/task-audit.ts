import { writeFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { EVIDENCE } from "./evidence";
export async function auditTask(page: Page, name: string, prefix = "work", theme: "light" | "dark" = "light") {
  const path = new URL(page.url()).pathname;
  await expect(page).toHaveTitle(
    path === "/planning" ? /^Gün Planlama/ : path === "/work" ? /^Çalışma kayıtları/ : /\S/,
  );
  // Tema değişince renk tokenları değişir. Sonlu CSS geçişleri bitince, ekran görüntüsü gibi ölçüyoruz.
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      document
        .getAnimations()
        .filter(a => a.playState === "running" && a.effect?.getTiming().iterations !== Infinity)
        .map(a => a.finished.catch(() => {})),
    );
  });
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  const reviewed: {
    target: unknown;
    reason: string;
    context: { nativeModal: boolean; ownedPlayerOverlap: boolean; taskSeparator: boolean };
    measured: unknown;
    verified: boolean;
  }[] = [];
  const record = () =>
    writeFileSync(
      `${EVIDENCE}/axe-${prefix}-${test.info().project.name}-${name}.json`,
      JSON.stringify({ violations: r.violations, incomplete: r.incomplete, reviewed }, null, 2),
    );
  record(); // Alttaki ölçüm hata verse bile ilk bulguyu koruyoruz.
  for (const item of r.incomplete) {
    expect(item.id).toBe("color-contrast");
    for (const node of item.nodes) {
      expect(
        node.any.some(check =>
          ["elmPartiallyObscuring", "elmPartiallyObscured", "pseudoContent"].includes(check.data?.messageKey),
        ),
      ).toBe(true);
      expect(node.target).toHaveLength(1);
      const selector = node.target[0];
      if (typeof selector !== "string") throw new Error("Unexpected shadow selector in native modal review");
      const element = page.locator(selector);
      const context = await element.evaluate(el => {
        const a = el.getBoundingClientRect(),
          b = document.querySelector("#work-player-slot")?.getBoundingClientRect();
        const row = el.closest(".r2-node > .r2-row");
        const separator = row && getComputedStyle(row, "::after");
        return {
          taskSeparator:
            !!separator &&
            separator.content === '""' &&
            separator.position === "absolute" &&
            parseFloat(separator.height) <= 1 &&
            separator.pointerEvents === "none",
          nativeModal: !!el.closest("dialog")?.matches(":modal"),
          ownedPlayerOverlap:
            !!b &&
            (!!el.closest("#work-player-slot") ||
              (!!el.closest("#main") && a.bottom > b.top && a.top < b.bottom && a.right > b.left && a.left < b.right)),
        };
      });
      if (node.any.some(check => check.data?.messageKey === "pseudoContent"))
        expect(context.taskSeparator, `${selector}: known empty one-pixel task separator only`).toBe(true);
      // Kaydırma metni gerçekten göstermeli, sabit oynatıcı yerinde kalır. Alttaki tıklanabilirlik ölçümü de geçmeli.
      if (context.nativeModal) await element.scrollIntoViewIfNeeded();
      else await element.evaluate(el => el.scrollIntoView({ block: "center" }));
      const measured = await element.evaluate(el => {
        let background: Element | null = el;
        while (background && getComputedStyle(background).backgroundColor === "rgba(0, 0, 0, 0)")
          background = background.parentElement;
        if (!background) throw new Error("No opaque background for contrast review");
        const fg = getComputedStyle(el).color;
        const bg = getComputedStyle(background).backgroundColor;
        const luminance = (color: string) => {
          const channels = color
            .match(/[\d.]+/g)!
            .map(Number)
            .slice(0, 3)
            .map(v => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
          return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
        };
        const front = luminance(fg);
        const back = luminance(bg);
        // SVG paths and clipped screen-reader labels are not visible text lines.
        const range = document.createRange();
        const rects: DOMRect[] = [];
        const text = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let node = text.nextNode(); node; node = text.nextNode()) {
          if (!node.textContent?.trim() || node.parentElement?.closest(".sr-only")) continue;
          range.selectNodeContents(node);
          rects.push(...range.getClientRects());
        }
        const clip = el.closest(".surface-body")?.getBoundingClientRect() ?? { top: 0, bottom: innerHeight };
        const samples = rects
          .filter(
            rect =>
              rect.height &&
              rect.width &&
              rect.top >= Math.max(0, clip.top) &&
              rect.bottom <= Math.min(innerHeight, clip.bottom),
          )
          .flatMap(rect =>
            [
              rect.left + Math.min(1, rect.width / 4),
              rect.left + rect.width / 2,
              rect.right - Math.min(1, rect.width / 4),
            ].map(x => {
              const hit = document.elementFromPoint(x, rect.top + rect.height / 2);
              return hit === el || (hit !== null && el.contains(hit));
            }),
          );
        return {
          taskPalette: ["--surface", "--surface-2", "--primary-soft", "--hover"].map(token => {
            const probe = document.createElement("span");
            probe.style.backgroundColor = `var(${token})`;
            document.body.append(probe);
            const color = getComputedStyle(probe).backgroundColor;
            probe.remove();
            return color;
          }),
          foreground: fg,
          background: bg,
          ratio: (Math.max(front, back) + 0.05) / (Math.min(front, back) + 0.05),
          samples,
          nativeModal: el.closest("dialog")?.matches(":modal"),
          backgroundImage: getComputedStyle(background).backgroundImage,
          opacity: getComputedStyle(background).opacity,
        };
      });
      const entry = {
        target: node.target,
        reason:
          "Known empty task separator, native modal or measured player overlap; actual contrast and visible text-line hit tests; rule remains enabled.",
        context,
        measured,
        verified: false,
      };
      reviewed.push(entry);
      record();
      const darkPalette = [
        "rgb(24, 25, 28)",
        "rgb(34, 35, 39)",
        "rgb(61, 28, 31)",
        "rgb(58, 42, 18)",
        "rgb(13, 37, 64)",
      ];
      const lightPalette = [
        "rgb(255, 255, 255)",
        "rgb(242, 242, 242)",
        "rgb(253, 236, 238)",
        "rgb(255, 244, 229)",
        "rgb(235, 244, 255)",
      ];
      const allowed = theme === "dark" ? darkPalette : lightPalette;
      // Telefondaki sabit alt menü etiketini axe kısmen örtülü sayar; kontrastı aşağıda yine ölçülür.
      const bottomNav = String(selector).includes(".mobile-navigation");
      expect(context.nativeModal || context.ownedPlayerOverlap || bottomNav || context.taskSeparator).toBe(true);
      expect(
        context.taskSeparator
          ? [...allowed, ...measured.taskPalette, theme === "dark" ? "rgb(17, 18, 20)" : "rgb(250, 250, 250)"]
          : context.nativeModal
            ? allowed
            : [...allowed, theme === "dark" ? "rgb(17, 18, 20)" : "rgb(250, 250, 250)"],
      ).toContain(measured.background);
      expect(measured.backgroundImage).toBe("none");
      expect(measured.opacity).toBe("1");
      expect(measured.ratio).toBeGreaterThanOrEqual(4.5);
      expect(measured.samples.length).toBeGreaterThan(0);
      if (bottomNav) expect(measured.samples.filter(Boolean).length).toBeGreaterThan(measured.samples.length / 2);
      else expect(measured.samples.every(Boolean)).toBe(true);
      entry.verified = true;
    }
  }
  record();
  expect(r.violations.map(x => ({ id: x.id, targets: x.nodes.map(n => n.target) }))).toEqual([]);
}
