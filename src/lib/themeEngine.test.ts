import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CURATED_SCIENTIFIC_PALETTES,
  computeAdaptivePalette,
  contrastRatio,
  ensureReadableAccentText,
  normalizeHex,
  pickBestContrastForeground,
} from './themeEngine.ts';

test('normalizeHex expands 3-digit hex and falls back safely on invalid input', () => {
  assert.equal(normalizeHex('#0af', '#38BDF8'), '#00AAFF');
  assert.equal(normalizeHex('not-a-color', '#38BDF8'), '#38BDF8');
});

test('pickBestContrastForeground always achieves strong WCAG contrast on light and dark accents', () => {
  const onCyan = pickBestContrastForeground('#38BDF8');
  assert.equal(onCyan, '#05080D');
  assert.ok(contrastRatio('#38BDF8', onCyan) >= 8);

  const onDeepBlue = pickBestContrastForeground('#1D4ED8');
  assert.equal(onDeepBlue, '#FFFFFF');
  assert.ok(contrastRatio('#1D4ED8', onDeepBlue) >= 6);
});

test('computeAdaptivePalette automatically lifts low-contrast dark accents to WCAG AA >= 4.5:1', () => {
  const tokens = computeAdaptivePalette({
    accentColor: '#1E293B',
    backgroundDark: '#06090F',
    defaultMode: 'dark',
  });
  assert.ok(tokens.contrastAccentOnCanvas >= 4.5);
  assert.ok(tokens.contrastFgOnAccent >= 4.5);

  const lifted = ensureReadableAccentText('#1E3A8A', '#06090F', true);
  assert.ok(contrastRatio(lifted, '#06090F') >= 4.5);
});

test('all curated scientific palettes pass WCAG AA contrast automatically', () => {
  assert.ok(CURATED_SCIENTIFIC_PALETTES.length >= 6);
  for (const preset of CURATED_SCIENTIFIC_PALETTES) {
    const tokens = computeAdaptivePalette({
      accentColor: preset.accentColor,
      backgroundDark: preset.backgroundDark,
      defaultMode: preset.defaultMode,
    });
    assert.ok(
      tokens.contrastAccentOnCanvas >= 4.5,
      `${preset.name} accent text contrast was ${tokens.contrastAccentOnCanvas}`
    );
    assert.ok(
      tokens.contrastFgOnAccent >= 4.5,
      `${preset.name} button fg contrast was ${tokens.contrastFgOnAccent}`
    );
  }
});
