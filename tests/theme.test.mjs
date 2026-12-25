// Проверки темы RelKis: встроенные шрифты (W17A-17), контраст Washi в тёмной схеме (W17A-18),
// префиксы -webkit-mask и :focus для input[type=email/password/url] (W17A-19), плюс инварианты каталога Obsidian.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../theme.css', import.meta.url), 'utf8');

function srgbToLinear(c) {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(c) {
  const clamped = Math.min(1, Math.max(0, c));
  return clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * (clamped ** (1 / 2.4)) - 0.055;
}

function hexToRgb(hex) {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  assert.ok(m, `Expected #rrggbb hex, got ${hex}`);
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

function rgbToOklab([r8, g8, b8]) {
  const r = srgbToLinear(r8), g = srgbToLinear(g8), b = srgbToLinear(b8);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  ];
}

function oklabToRgb([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  return [
    Math.round(linearToSrgb(+4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s) * 255),
    Math.round(linearToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s) * 255),
    Math.round(linearToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s) * 255),
  ];
}

function mixOklab(hexA, weightA, hexB) {
  const A = rgbToOklab(hexToRgb(hexA));
  const B = rgbToOklab(hexToRgb(hexB));
  return oklabToRgb([
    A[0] * weightA + B[0] * (1 - weightA),
    A[1] * weightA + B[1] * (1 - weightA),
    A[2] * weightA + B[2] * (1 - weightA),
  ]);
}

function contrastRatio(rgb1, rgb2) {
  const lum = ([r, g, b]) => 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
  const l1 = lum(rgb1), l2 = lum(rgb2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

test('инварианты каталога Obsidian: нет :has(, все var(--nt-*) заданы, скобки сбалансированы', () => {
  assert.ok(!css.includes(':has('), 'в theme.css не должно быть :has(');
  const used = new Set([...css.matchAll(/var\((--nt-[a-z0-9-]+)/g)].map((m) => m[1]));
  const defined = new Set([...css.matchAll(/(--nt-[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
  const missing = [...used].filter((v) => !defined.has(v));
  assert.deepEqual(missing, [], `не определены переменные: ${missing.join(', ')}`);
  // Проверка баланса фигурных скобок вне комментариев и строк
  const stripped = css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '""');
  let depth = 0;
  for (const ch of stripped) {
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      assert.ok(depth >= 0, 'лишняя закрывающая скобка } в theme.css');
    }
  }
  assert.equal(depth, 0, 'незакрытая фигурная скобка { в theme.css');
});

test('W17A-17: встроены реальные начертания Nebula Spectral 400/500 и Nebula Sans 400/500/600 (валидные WOFF2)', () => {
  const faces = [...css.matchAll(/@font-face\s*\{([^}]+)\}/g)].map((m) => {
    const body = m[1];
    const family = /font-family:\s*'([^']+)'/.exec(body)?.[1];
    const style = /font-style:\s*([^;]+)/.exec(body)?.[1]?.trim();
    const weight = Number(/font-weight:\s*(\d+)/.exec(body)?.[1]);
    const b64 = /data:font\/woff2;base64,([A-Za-z0-9+/=]+)/.exec(body)?.[1];
    assert.ok(b64 && b64.length > 1000, `отсутствует base64 woff2 для ${family} ${weight}`);
    const magic = Buffer.from(b64.slice(0, 8), 'base64').subarray(0, 4).toString('ascii');
    assert.equal(magic, 'wOF2', `${family} ${weight} должен иметь заголовок WOFF2`);
    return `${family}:${style}:${weight}`;
  });
  assert.deepEqual(faces, [
    'Nebula Spectral:normal:400',
    'Nebula Spectral:normal:500',
    'Nebula Sans:normal:400',
    'Nebula Sans:normal:500',
    'Nebula Sans:normal:600',
  ]);
  // Все веса, задаваемые темой в переменных (--h3-weight: 500, --bold-weight: 600 и т.д.), покрыты встроенными @font-face
  assert.match(css, /--h3-weight:\s*500/);
  assert.match(css, /--bold-weight:\s*600/);
});

test('W17A-18: rk-dark-washi не наследует тёмные --rk-sec-* Style Settings, контраст разделов >= 4.5:1 и --nt-cover/--nt-box-shadow разделены по схемам', () => {
  const overrideRe = /body\.theme-dark\.nb-os-washi:not\(\.css-settings-manager\),\s*body\.theme-dark\.nb-os-washi\.rk-dark-auto,\s*body\.theme-dark\.rk-dark-washi\s*\{([^}]+)\}/g;
  const blocks = [...css.matchAll(overrideRe)].map((m) => m[1]);
  assert.ok(blocks.length >= 1, 'должен быть отдельный блок секций для dark-mode Washi');
  const secBlock = blocks[blocks.length - 1];
  const washiBg = hexToRgb('#faf7ef');
  const washiSide = hexToRgb('#f3efe4');
  for (let i = 0; i < 10; i++) {
    const m = new RegExp(`--nt-sec-${i}:\\s*([^;]+);`).exec(secBlock);
    assert.ok(m, `в dark-mode Washi должен быть задан --nt-sec-${i}`);
    const val = m[1].trim();
    assert.ok(!val.includes('--rk-sec-'), `--nt-sec-${i} в rk-dark-washi не должен ссылаться на dark --rk-sec-*`);
    // В дереве файлов заголовки папок 0..9 рисуются через color-mix(in oklab, var(--nt-sec) 72%, var(--nt-text))
    const rendered = mixOklab(val, 0.72, '#1c1a17');
    const crNote = contrastRatio(rendered, washiBg);
    const crSide = contrastRatio(rendered, washiSide);
    assert.ok(crNote >= 4.5, `раздел ${i} (${val}) на #faf7ef: контраст ${crNote.toFixed(2)} < 4.5`);
    assert.ok(crSide >= 4.5, `раздел ${i} (${val}) на #f3efe4: контраст ${crSide.toFixed(2)} < 4.5`);
  }

  // --background-modifier-cover и --background-modifier-box-shadow идут через переменные --nt-cover / --nt-box-shadow
  assert.match(css, /--background-modifier-cover:\s*var\(--nt-cover\)/);
  assert.match(css, /--background-modifier-box-shadow:\s*var\(--nt-box-shadow\)/);
  const darkBlock = /body\.theme-dark\s*\{([^}]+)\}/.exec(css)?.[1] || '';
  const lightWashiBlock = /body\.theme-light,\s*body\.theme-dark\.nb-os-washi:not\(\.css-settings-manager\),\s*body\.theme-dark\.nb-os-washi\.rk-dark-auto,\s*body\.theme-dark\.rk-dark-washi\s*\{([^}]+)\}/.exec(css)?.[1] || '';
  const darkCover = /--nt-cover:\s*([^;]+);/.exec(darkBlock)?.[1];
  const lightCover = /--nt-cover:\s*([^;]+);/.exec(lightWashiBlock)?.[1];
  const darkShadow = /--nt-box-shadow:\s*([^;]+);/.exec(darkBlock)?.[1];
  const lightShadow = /--nt-box-shadow:\s*([^;]+);/.exec(lightWashiBlock)?.[1];
  assert.ok(darkCover && lightCover && darkCover !== lightCover, '--nt-cover должен различаться в тёмной и светлой/Washi схемах');
  assert.ok(darkShadow && lightShadow && darkShadow !== lightShadow, '--nt-box-shadow должен различаться в тёмной и светлой/Washi схемах');
});

test('W17A-19: каждый mask/mask-image/mask-size предваряется -webkit-*, а input[type=email/password/url] имеют :focus-рамку', () => {
  // Убираем base64-шрифты и комментарии для быстрого разбора CSS-правил
  const rulesCss = css.replace(/@font-face\s*\{[^}]+\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  // Проверяем все объявления mask / mask-image / mask-size (не -webkit-*)
  const decls = [...rulesCss.matchAll(/(?:^|[;{\s])(-webkit-)?(mask(?:-image|-size)?)\s*:\s*([^;}\n]+)/gm)];
  const unprefixed = decls.filter((m) => !m[1]);
  assert.ok(unprefixed.length >= 14, `ожидалось не меньше 14 объявлений mask*, найдено ${unprefixed.length}`);
  for (const m of unprefixed) {
    const prop = m[2];
    const val = m[3].trim();
    const before = rulesCss.slice(Math.max(0, m.index - 220), m.index);
    const expected = `-webkit-${prop}: ${val}`;
    assert.ok(before.includes(expected), `перед «${prop}: ${val}» отсутствует «${expected}»`);
  }

  // Проверяем :focus-правило для всех полей со сброшенным box-shadow
  const focusRule = /([^{}]*input\[type='text'\]:focus[^{}]*)\{([^}]+)\}/.exec(rulesCss);
  assert.ok(focusRule, 'должно существовать правило :focus для input');
  const selector = focusRule[1];
  for (const type of ['text', 'search', 'number', 'email', 'password', 'url']) {
    assert.ok(selector.includes(`input[type='${type}']:focus`), `в :focus пропущен input[type='${type}']`);
  }
  assert.match(focusRule[2], /box-shadow:\s*0 0 0 1px var\(--nt-accent\)/);
});
