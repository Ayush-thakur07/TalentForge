import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";
import { describe, expect, test } from "@jest/globals";

const root = process.cwd();
const publicRoot = resolve(root, "public");
const indexHtml = readFileSync(resolve(root, "index.html"), "utf8");
const loginCss = readFileSync(
  resolve(root, "src/assets/Components/Authentication/Login/Login.css"),
  "utf8",
);
const manifest = JSON.parse(
  readFileSync(resolve(publicRoot, "favicon-package/site.webmanifest"), "utf8"),
);

describe("login document and favicon checkpoints", () => {
  test("declares favicon, PNG, Apple touch, and manifest assets that exist", () => {
    const paths = [...indexHtml.matchAll(/href="(\/favicon-package\/[^"]+)"/g)]
      .map((match) => match[1]);

    expect(paths).toEqual(
      expect.arrayContaining([
        "/favicon-package/favicon.svg",
        "/favicon-package/favicon-16x16.png",
        "/favicon-package/favicon-32x32.png",
        "/favicon-package/favicon-96x96.png",
        "/favicon-package/favicon.ico",
        "/favicon-package/apple-touch-icon.png",
        "/favicon-package/site.webmanifest",
      ]),
    );
    for (const path of paths) {
      expect(existsSync(resolve(publicRoot, path.slice(1)))).toBe(true);
    }
  });

  test("manifest icon URLs resolve to existing packaged files", () => {
    expect(manifest.icons).toHaveLength(3);
    for (const icon of manifest.icons) {
      expect(existsSync(resolve(publicRoot, icon.src.slice(1)))).toBe(true);
    }
  });

  test("uses a product title instead of Vite's starter title", () => {
    expect(indexHtml).toMatch(/<title>[^<]*TalentForge<\/title>/);
    expect(indexHtml).not.toMatch(/Vite \+ React/i);
  });

  test("declares small PNG fallbacks and the login-specific page title", () => {
    expect(indexHtml).toMatch(/sizes="16x16"/);
    expect(indexHtml).toMatch(/sizes="32x32"/);
    expect(indexHtml).toMatch(/<title>Log in \| TalentForge<\/title>/);
  });

  test("provides responsive CSS breakpoints and visible focus styles", () => {
    expect(loginCss).toMatch(/@media \(max-width: 380px\)/);
    expect(loginCss).toMatch(/@media \(max-width: 560px\)/);
    expect(loginCss).toMatch(/:focus-visible/);
    expect(loginCss).toMatch(/\.login-page\s*\{[\s\S]*?overflow: auto/);
  });

  test("uses at least 44px auth target sizes", () => {
    expect(loginCss).toMatch(/\.toggle-password-btn\s*\{[\s\S]*?width: 44px;[\s\S]*?height: 44px;/);
    expect(loginCss).toMatch(/\.remember-label\s*\{[\s\S]*?min-height: 44px;/);
    expect(loginCss).toMatch(/\.forgot-password-btn\s*\{[\s\S]*?min-height: 44px;/);
  });
});
