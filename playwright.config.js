import { defineConfig } from '@playwright/test';

// The site stands on a path of its own here, as it does on GitHub Pages.
export const BASE = 'http://127.0.0.1:4180/anthonix-aero/';

export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: !!process.env.CI,
  reporter: 'line',
  use: { baseURL: BASE, screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
    {
      name: 'phone',
      use: {
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      },
    },
  ],
  webServer: {
    command:
      'node scripts/build.js && node scripts/serve.js --base /anthonix-aero/',
    url: BASE,
    reuseExistingServer: false,
  },
});
