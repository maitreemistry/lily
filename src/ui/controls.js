/** The nearly invisible control corner: sound, theme, replay. */
export function initControls({ onSound, onTheme, onReplay }) {
  const q = (a) => document.querySelector(`[data-action="${a}"]`);
  const sound = q('sound'), theme = q('theme'), replay = q('replay');
  const stop = (e) => e.stopPropagation();
  for (const b of [sound, theme, replay]) b.addEventListener('pointerdown', stop);

  sound.addEventListener('click', () => {
    const on = onSound();
    sound.setAttribute('aria-pressed', String(on));
    sound.setAttribute('aria-label', on ? 'Sound on' : 'Sound');
  });
  theme.addEventListener('click', () => {
    const morning = onTheme();
    theme.setAttribute('aria-pressed', String(morning));
    theme.setAttribute('aria-label', morning ? 'Night theme' : 'Morning theme');
  });
  replay.addEventListener('click', () => onReplay());
}
