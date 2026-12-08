import { expect, test } from '@playwright/test';
import { gotoInterview } from './support/document-check.js';

test.use({
  launchOptions: {
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  },
});

test('TC-05 records a full 120-second answer in Chrome with a simulated device', async ({ page }) => {
  test.skip(!process.env.AIL_VERIFY_RECORDING_DURATION, 'Run explicitly to verify the two-minute recording.');
  test.setTimeout(145_000);
  await gotoInterview(page, 'http://localhost:18080/interview.html?seconds=120');
  await page.getByRole('button', { name: '바로 답변' }).click();
  await expect(page.locator('#capture')).toHaveText('답변 녹음 중');
  await expect(page.locator('#recording-summary')).toBeVisible({ timeout: 125_000 });
  const summary = await page.locator('#recording-summary').textContent();
  expect(summary).toMatch(/audio\/webm.* · [1-9][\d,]*바이트/);
  console.log(summary);
  await expect(page.locator('#question-number')).toHaveText('2번 질문');
});
