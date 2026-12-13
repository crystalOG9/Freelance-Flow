import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientRoot = path.resolve(__dirname, '..');

const navbarPath = path.join(clientRoot, 'src', 'components', 'Navbar.jsx');
const indexCssPath = path.join(clientRoot, 'src', 'index.css');
const distDir = path.join(clientRoot, 'dist');
const distAssetsDir = path.join(distDir, 'assets');

describe('PRO Navbar Avatar Animated Ring — Source & Built Asset Regression Tests', () => {
  test('Navbar.jsx gates the animated ring strictly on user?.plan === "PRO" with proper z-index layering and accessibility', () => {
    const src = fs.readFileSync(navbarPath, 'utf8');

    // Ring must be gated on PRO plan and rendered inside the top-right header avatar button
    const headerStart = src.indexOf('<header');
    const dropdownStart = src.indexOf('aria-label="Account and subscription details"');
    const headerEnd = src.indexOf('</header>');

    assert.notEqual(headerStart, -1, 'Expected <header> in Navbar.jsx');
    assert.notEqual(dropdownStart, -1, 'Expected profile dropdown region in Navbar.jsx');
    assert.notEqual(headerEnd, -1, 'Expected </header> in Navbar.jsx');
    assert.ok(headerStart < dropdownStart && dropdownStart < headerEnd);

    const avatarButtonSection = src.slice(headerStart, dropdownStart);
    assert.match(
      avatarButtonSection,
      /user\?\.plan\s*===\s*['"]PRO['"]\s*&&\s*\([\s\S]*?className="[^"]*ff-pro-avatar-ring[^"]*"[\s\S]*?data-testid="pro-avatar-ring"/,
      'Top-right avatar button must gate ff-pro-avatar-ring / pro-avatar-ring strictly on user?.plan === "PRO"'
    );
    assert.match(avatarButtonSection, /aria-hidden="true"/, 'Ring element must be aria-hidden="true"');
    assert.match(avatarButtonSection, /pointer-events-none/, 'Ring element must be pointer-events-none');
    assert.match(avatarButtonSection, /aria-expanded=\{profileOpen\}/, 'Avatar button must keep aria-expanded');
    assert.match(avatarButtonSection, /aria-haspopup="true"/, 'Avatar button must keep aria-haspopup');

    // Layering: ring (z-0) < initials (z-10) < status dot (z-20)
    assert.match(avatarButtonSection, /className="ff-pro-avatar-ring z-0 pointer-events-none"/);
    assert.match(avatarButtonSection, /<span className="relative z-10">/);
    assert.match(avatarButtonSection, /z-20\s+w-2\.5\s+h-2\.5/);
  });

  test('Navbar.jsx strictly isolates the animated ring from the larger avatar inside the profile dropdown', () => {
    const src = fs.readFileSync(navbarPath, 'utf8');
    const dropdownStart = src.indexOf('aria-label="Account and subscription details"');
    const headerEnd = src.indexOf('</header>');
    assert.notEqual(dropdownStart, -1);
    assert.notEqual(headerEnd, -1);

    const dropdownSection = src.slice(dropdownStart, headerEnd);
    assert.match(dropdownSection, /w-10 h-10 rounded-full/, 'Expected larger dropdown avatar');
    assert.doesNotMatch(
      dropdownSection,
      /pro-avatar-ring|ff-pro-avatar-ring/,
      'Dropdown avatar MUST NOT render pro-avatar-ring or ff-pro-avatar-ring'
    );
  });

  test('Navbar.jsx uses dark-mode-safe PRO avatar tokens instead of bg-[var(--ff-graphite)] + text-white', () => {
    const src = fs.readFileSync(navbarPath, 'utf8');
    const headerStart = src.indexOf('<header');
    const dropdownStart = src.indexOf('aria-label="Account and subscription details"');
    const headerEnd = src.indexOf('</header>');

    assert.notEqual(headerStart, -1);
    assert.notEqual(dropdownStart, -1);
    assert.notEqual(headerEnd, -1);

    const avatarButtonSection = src.slice(headerStart, dropdownStart);
    const dropdownSection = src.slice(dropdownStart, headerEnd);

    // Neither avatar may pair --ff-graphite (which flips near-white in dark mode) with text-white
    assert.doesNotMatch(
      avatarButtonSection,
      /bg-\[var\(--ff-graphite\)\][^'"`]*text-white|text-white[^'"`]*bg-\[var\(--ff-graphite\)\]/,
      'Top-right PRO avatar button must not pair bg-[var(--ff-graphite)] with text-white'
    );
    assert.doesNotMatch(
      dropdownSection,
      /bg-\[var\(--ff-graphite\)\][^'"`]*text-white|text-white[^'"`]*bg-\[var\(--ff-graphite\)\]/,
      'Dropdown PRO avatar must not pair bg-[var(--ff-graphite)] with text-white'
    );

    // Both PRO avatars must use dark-mode-safe semantic tokens
    assert.match(
      avatarButtonSection,
      /bg-\[var\(--ff-pro-avatar-bg\)\]/,
      'Top-right PRO avatar button must use bg-[var(--ff-pro-avatar-bg)]'
    );
    assert.match(
      avatarButtonSection,
      /text-\[var\(--ff-pro-avatar-fg\)\]/,
      'Top-right PRO avatar button must use text-[var(--ff-pro-avatar-fg)]'
    );
    assert.match(
      dropdownSection,
      /bg-\[var\(--ff-pro-avatar-bg\)\]/,
      'Dropdown PRO avatar must use bg-[var(--ff-pro-avatar-bg)]'
    );
    assert.match(
      dropdownSection,
      /text-\[var\(--ff-pro-avatar-fg\)\]/,
      'Dropdown PRO avatar must use text-[var(--ff-pro-avatar-fg)]'
    );
  });

  test('index.css defines @keyframes ff-pro-ring-spin, .ff-pro-avatar-ring rules, FreelanceFlow palette, and reduced-motion rule', () => {
    const css = fs.readFileSync(indexCssPath, 'utf8');

    assert.match(
      css,
      /@keyframes\s+ff-pro-ring-spin\s*\{[\s\S]*?0%\s*\{\s*transform:\s*rotate\(0deg\);\s*\}[\s\S]*?100%\s*\{\s*transform:\s*rotate\(360deg\);\s*\}/,
      'Expected @keyframes ff-pro-ring-spin rotating 0deg -> 360deg'
    );
    assert.match(
      css,
      /\.ff-pro-avatar-ring\s*\{[\s\S]*?pointer-events:\s*none;[\s\S]*?conic-gradient\([\s\S]*?animation:\s*ff-pro-ring-spin\s+[^;]+linear\s+infinite;/,
      'Expected .ff-pro-avatar-ring with pointer-events: none, conic-gradient, and continuous linear infinite animation'
    );
    assert.match(css, /var\(--ff-coral\)/, 'Ring gradient must use --ff-coral palette token');
    assert.match(css, /var\(--ff-peach\)/, 'Ring gradient must use --ff-peach palette token');
    assert.match(
      css,
      /@media\s*\(prefers-reduced-motion:\s*reduce\)/,
      'index.css must retain prefers-reduced-motion safeguard'
    );
  });

  test('index.css declares --ff-pro-avatar-bg and --ff-pro-avatar-fg in both :root and [data-theme="dark"] and keeps .ff-pro-avatar-ring free of literal colours', () => {
    const css = fs.readFileSync(indexCssPath, 'utf8');

    const rootMatch = css.match(/:root\s*\{([\s\S]*?)\n\}/);
    const darkMatch = css.match(/\[data-theme="dark"\]\s*\{([\s\S]*?)\n\}/);
    const ringMatch = css.match(/\.ff-pro-avatar-ring\s*\{([\s\S]*?)\n\}/);

    assert.ok(rootMatch, 'Expected :root token block in index.css');
    assert.ok(darkMatch, 'Expected [data-theme="dark"] token block in index.css');
    assert.ok(ringMatch, 'Expected .ff-pro-avatar-ring rule block in index.css');

    const rootBlock = rootMatch[1];
    const darkBlock = darkMatch[1];
    const ringBlock = ringMatch[1];

    assert.match(rootBlock, /--ff-pro-avatar-bg\s*:/, ':root must declare --ff-pro-avatar-bg');
    assert.match(rootBlock, /--ff-pro-avatar-fg\s*:/, ':root must declare --ff-pro-avatar-fg');
    assert.match(darkBlock, /--ff-pro-avatar-bg\s*:/, '[data-theme="dark"] must declare --ff-pro-avatar-bg');
    assert.match(darkBlock, /--ff-pro-avatar-fg\s*:/, '[data-theme="dark"] must declare --ff-pro-avatar-fg');

    assert.doesNotMatch(
      ringBlock,
      /#[0-9a-fA-F]{3,8}\b|\brgba?\s*\(/i,
      '.ff-pro-avatar-ring must not contain hardcoded hex/rgb/rgba colour literals outside :root/[data-theme="dark"]'
    );
  });

  test('client/dist contains built HTML, JS, and CSS assets including the PRO ring markup and keyframes', () => {
    const distIndexPath = path.join(distDir, 'index.html');
    assert.ok(fs.existsSync(distIndexPath), 'client/dist/index.html must exist');
    assert.ok(fs.existsSync(distAssetsDir), 'client/dist/assets must exist');

    const html = fs.readFileSync(distIndexPath, 'utf8');
    const assetFiles = fs.readdirSync(distAssetsDir);
    const jsFiles = assetFiles.filter((f) => f.endsWith('.js'));
    const cssFiles = assetFiles.filter((f) => f.endsWith('.css'));

    assert.ok(jsFiles.length > 0, 'Expected built JS assets in client/dist/assets');
    assert.ok(cssFiles.length > 0, 'Expected built CSS assets in client/dist/assets');
    assert.match(html, /\/assets\/index-[^"]+\.js/, 'dist/index.html must reference built entry JS');
    assert.match(html, /\/assets\/index-[^"]+\.css/, 'dist/index.html must reference built entry CSS');

    const allBuiltJs = jsFiles
      .map((f) => fs.readFileSync(path.join(distAssetsDir, f), 'utf8'))
      .join('\n');
    const allBuiltCss = cssFiles
      .map((f) => fs.readFileSync(path.join(distAssetsDir, f), 'utf8'))
      .join('\n');

    assert.match(allBuiltJs, /pro-avatar-ring/, 'Built JS bundle must include data-testid="pro-avatar-ring"');
    assert.match(allBuiltJs, /ff-pro-avatar-ring/, 'Built JS bundle must include ff-pro-avatar-ring class');
    assert.match(allBuiltCss, /ff-pro-ring-spin/, 'Built CSS bundle must include ff-pro-ring-spin keyframes');
    assert.match(allBuiltCss, /\.ff-pro-avatar-ring/, 'Built CSS bundle must include .ff-pro-avatar-ring rule');
  });
});
