import { expect, test } from '@playwright/test';
import { gotoInterview } from './support/document-check.js';

async function finishAnswer(page, options = '') {
  await gotoInterview(page, `/interview.html?seconds=60${options}`);
  await page.getByRole('button', { name: '바로 답변' }).click();
  await expect(page.locator('#capture')).toHaveText('답변 녹음 중');
  await page.getByRole('button', { name: '답변 완료' }).click();
}

async function state(page) {
  const id = new URL(page.url()).searchParams.get('id');
  return (await page.request.get(`/api/interviews/${id}`)).json();
}

async function controlStt(page) {
  await page.route('**/mock-stt.js', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      let previousAudio;
      export function simulateStt(audio, { signal }) {
        window.sttCalls = (window.sttCalls ?? 0) + 1;
        window.sameAudio = previousAudio === audio;
        window.receivedAudio = audio instanceof Blob && audio.size > 0;
        previousAudio = audio;
        return new Promise((resolve, reject) => {
          window.completeStt = () => { previousAudio = null; resolve(); };
          window.failStt = () => reject(new Error('test failure'));
          window.sttSignal = signal;
        });
      }
    `,
  }));
}

test('TC-01 calls STT once with a completed Blob, then sends only the state event', async ({ page }) => {
  await controlStt(page);
  const payloads = [];
  page.on('request', request => {
    if (request.url().endsWith('/events')) payloads.push(request.postDataJSON());
  });
  await finishAnswer(page);
  await expect.poll(() => page.evaluate(() => window.receivedAudio)).toBe(true);
  expect(await state(page)).toMatchObject({ phase: 'ANALYZING', acceptedAnswers: 1, convertedAnswers: 0 });
  await page.evaluate(() => window.completeStt());
  await expect(page.locator('#question-number')).toHaveText('2번 질문');
  expect(await page.evaluate(() => window.sttCalls)).toBe(1);
  expect(await state(page)).toMatchObject({ acceptedAnswers: 1, convertedAnswers: 1 });
  expect(payloads.map(body => Object.keys(body).sort())).toEqual([
    ['event', 'version'], ['event', 'version'], ['event', 'version'],
  ]);
});

test('TC-02 retries the same Blob and ignores duplicate retry clicks', async ({ page }) => {
  await controlStt(page);
  await finishAnswer(page);
  await expect.poll(() => page.evaluate(() => window.sttCalls)).toBe(1);
  await page.evaluate(() => window.failStt());
  const retry = page.getByRole('button', { name: '다시 시도', exact: true });
  await expect(retry).toBeVisible();
  await retry.evaluate(button => { button.click(); button.click(); });
  await expect.poll(() => page.evaluate(() => window.sttCalls)).toBe(2);
  expect(await page.evaluate(() => window.sameAudio)).toBe(true);
  await page.evaluate(() => window.completeStt());
  await expect(page.locator('#question-number')).toHaveText('2번 질문');
  expect(await state(page)).toMatchObject({ acceptedAnswers: 1, convertedAnswers: 1 });
});

test('TC-03 skip after the built-in mock failure preserves the conversion count', async ({ page }) => {
  await finishAnswer(page, '&stt=fail-once');
  await expect(page.locator('#analysis-status')).toHaveText('음성 변환에 실패했습니다.');
  await page.getByRole('button', { name: '건너뛰기' }).click();
  await expect(page.locator('#question-number')).toHaveText('2번 질문');
  await expect(page.locator('#recording-summary')).toBeHidden();
  expect(await state(page)).toMatchObject({ acceptedAnswers: 1, convertedAnswers: 0 });
});

for (const action of ['terminate', 'exit', 'reload']) {
  test(`TC-04 ${action} invalidates pending STT`, async ({ page }) => {
    await controlStt(page);
    await finishAnswer(page);
    await expect.poll(() => page.evaluate(() => window.sttCalls)).toBe(1);
    if (action === 'terminate') {
      await page.getByRole('button', { name: '면접 종료' }).click();
      await expect(page.locator('#phase')).toHaveText('면접을 직접 종료했습니다.');
    } else if (action === 'exit') {
      await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide')));
    } else {
      await page.reload();
      await expect(page.locator('#analysis-status')).toContainText('이 페이지에 녹음본이 없습니다.');
      await expect(page.getByRole('button', { name: '다시 시도', exact: true })).toBeHidden();
      await page.getByRole('button', { name: '건너뛰기' }).click();
      await expect(page.locator('#question-number')).toHaveText('2번 질문');
    }

    if (action !== 'reload') {
      await page.evaluate(() => {
        if (!window.sttSignal.aborted) throw new Error('STT was not cancelled');
        window.completeStt();
      });
    }
    await expect(page.locator('#recording-summary')).toBeHidden();
    expect(await state(page)).toMatchObject({
      phase: { terminate: 'ENDED', exit: 'ANALYZING', reload: 'PREPARING' }[action],
      acceptedAnswers: 1,
      convertedAnswers: 0,
    });
  });
}
