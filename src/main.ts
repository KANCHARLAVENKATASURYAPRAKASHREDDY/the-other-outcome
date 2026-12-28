// Entry point for THE OTHER OUTCOME.
// Imports the archival offline stylesheet, waits briefly for bundled local webfonts,
// initializes GameApp, and exposes a clean unmount hook on beforeunload.

import './styles/main.css';
import { createGameApp } from './core/gameApp';

async function waitForLocalFonts(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    // Explicitly nudge the four bundled Fontsource styles so canvas textures and first paint match.
    await Promise.race([
      Promise.allSettled([
        document.fonts.load('500 18px "Cormorant Garamond"'),
        document.fonts.load('italic 400 18px "Cormorant Garamond"'),
        document.fonts.load('500 14px "Inter"'),
        document.fonts.load('500 13px "JetBrains Mono"'),
      ]).then(() => document.fonts.ready),
      new Promise<void>((resolve) => window.setTimeout(resolve, 1200)),
    ]);
  } catch {
    // Fall back silently to Liberation/DejaVu stacks if FontFace API throws.
  }
}

async function bootstrap(): Promise<void> {
  await waitForLocalFonts();
  const app = createGameApp();
  await app.start();

  window.addEventListener('beforeunload', () => {
    app.dispose();
  });
}

void bootstrap();
