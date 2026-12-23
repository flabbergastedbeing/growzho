#!/usr/bin/env node
/*
 * Responsive check for the Growzho site (dev-only, never shipped: it lives outside public/).
 *
 *   npm i -D playwright && npx playwright install chromium     (once)
 *   npx serve public -l 8080                                   (in another terminal)
 *   node scripts/responsive-check.mjs http://localhost:8080/
 *
 * For each width (and one landscape phone), in light and dark:
 *   - FAIL if the page scrolls sideways (scrollWidth > innerWidth)
 *   - FAIL if visible text is under 11px, or body copy (<p> that isn't meta/small/label) under 16px
 *   - FAIL if a link, button, summary or input is under 44×44px in a touch-emulated context
 *     (inline links inside running text are exempt, as WCAG 2.5.8 allows; a checkbox's hit area is its label)
 *   - records page height, and saves full-page screenshots to scripts/out/
 * Exits with code 1 if anything fails.
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const URL_ = process.argv[2] || 'http://localhost:8080/';
const CHROME = process.env.CHROME_PATH || undefined;
const OUT = new URL('./out/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const VIEWS = [320, 360, 390, 430, 600, 768, 820, 1024, 1280, 1440, 1920].map((w) => ({ w, h: w >= 1024 ? 900 : w >= 600 ? 1024 : 800 }));
VIEWS.push({ w: 844, h: 390, name: '844x390-landscape' });
const THEMES = ['light', 'dark'];

const AUDIT = () => {
  const vis = (el) => { const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && !el.closest('.hp,.sr,.skip,.mmenu,[inert]'); };
  const out = { hscroll: document.documentElement.scrollWidth > innerWidth, scrollWidth: document.documentElement.scrollWidth, small: [], body: [], targets: [] };
  const seen = new Set(), w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const el = w.currentNode.parentElement; if (!w.currentNode.textContent.trim() || seen.has(el) || !vis(el)) continue; seen.add(el);
    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs < 11) out.small.push(`${fs}px ${el.tagName}.${el.className}`);
    const p = el.closest('p');
    if (p && p === el && !p.closest('.meta,.label,.small,.err,.form-status,.reassure,.note,figcaption,.vf') && !p.matches('.meta,.label,.small,.mono') && fs < 16) out.body.push(`${fs}px P.${p.className} "${p.textContent.trim().slice(0, 30)}"`);
  }
  document.querySelectorAll('a[href], button, summary, input:not([type=hidden]), select, textarea').forEach((el) => {
    if (!vis(el) || el.closest('[aria-hidden="true"]')) return;
    // inline links inside running text are exempt (WCAG 2.5.8 "inline" exception)
    if (el.tagName === 'A' && getComputedStyle(el).display === 'inline' && el.closest('p, li, span.consent-text, label') && el.parentElement.textContent.trim().length > el.textContent.trim().length + 10) return;
    let box = el.getBoundingClientRect();
    if (el.matches('input[type=checkbox], input[type=radio]') && el.closest('label')) box = el.closest('label').getBoundingClientRect();
    if (box.width < 43.5 || box.height < 43.5) out.targets.push(`${Math.round(box.width)}×${Math.round(box.height)} ${el.tagName}.${(el.className && el.className.baseVal !== undefined) ? el.className.baseVal : el.className} "${(el.textContent || el.getAttribute('aria-label') || el.name || '').trim().slice(0, 24)}"`);
  });
  out.height = document.documentElement.scrollHeight;
  const svc = document.getElementById('services'); out.servicesTop = svc ? svc.getBoundingClientRect().top + scrollY : 0;
  return out;
};

const browser = await chromium.launch(CHROME ? { executablePath: CHROME } : {});
let failed = 0; const heights = {};
for (const theme of THEMES) {
  for (const v of VIEWS) {
    const touch = v.w < 1024 || !!v.name;
    const ctx = await browser.newContext({ viewport: { width: v.w, height: v.h }, hasTouch: true, isMobile: touch, deviceScaleFactor: 1, colorScheme: theme });
    const pg = await ctx.newPage();
    await pg.addInitScript((t) => { try { localStorage.setItem('gz-theme-v2', t); sessionStorage.setItem('gz-seen', '1'); } catch (e) {} }, theme);
    await pg.goto(URL_, { waitUntil: 'networkidle' });
    // reveal everything (scroll through once), then audit
    const h0 = await pg.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < h0; y += Math.round(v.h * 0.8)) { await pg.evaluate((yy) => scrollTo(0, yy), y); await pg.waitForTimeout(60); }
    await pg.evaluate(() => scrollTo(0, 0)); await pg.waitForTimeout(1500);
    const r = await pg.evaluate(AUDIT);
    const label = `${theme.padEnd(5)} ${(v.name || v.w + 'px').padEnd(18)}`;
    const problems = [];
    if (r.hscroll) problems.push(`horizontal scroll (scrollWidth ${r.scrollWidth} > ${v.w})`);
    if (r.small.length) problems.push(`${r.small.length} text under 11px: ${r.small.slice(0, 3).join(' | ')}`);
    if (r.body.length) problems.push(`${r.body.length} body text under 16px: ${r.body.slice(0, 3).join(' | ')}`);
    if (r.targets.length) problems.push(`${r.targets.length} touch targets under 44px: ${r.targets.slice(0, 4).join(' | ')}`);
    heights[`${theme}-${v.name || v.w}`] = r.height;
    console.log(`${problems.length ? 'FAIL' : 'ok  '} ${label} height ${String(r.height).padStart(5)}  services@${(r.servicesTop / v.h).toFixed(2)} screens${problems.length ? '\n       - ' + problems.join('\n       - ') : ''}`);
    if (problems.length) failed++;
    await pg.screenshot({ path: `${OUT}${theme}-${v.name || v.w}.png`, fullPage: true });
    await ctx.close();
  }
}
await browser.close();
const ratio = heights['light-820'] / heights['light-1280'];
console.log(`\nheight 820 / 1280 = ${ratio.toFixed(2)} (target ≤ 1.20)`);
if (ratio > 1.2) { console.log('FAIL height ratio'); failed++; }
console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
