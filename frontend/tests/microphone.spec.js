import { expect, test } from '@playwright/test';

async function simulateMicrophone(page, failure) {
  await page.addInitScript(errorName => {
    const events = [];
    window.microphoneEvents = events;
    navigator.mediaDevices.getUserMedia = async constraints => {
      events.push(['request', constraints]);
      if (errorName) throw new DOMException('', errorName);
      return { getTracks: () => [{ stop: () => events.push(['release']) }] };
    };
    window.MediaRecorder = class extends EventTarget {
      static isTypeSupported(type) {
        return type === 'audio/webm;codecs=opus';
      }
      state = 'inactive';
      constructor(stream, { mimeType }) {
        super();
        this.mimeType = mimeType;
      }
      start() {
        this.state = 'recording';
        events.push(['start']);
      }
      stop() {
        this.state = 'inactive';
        events.push(['stop']);
        queueMicrotask(() => {
          this.dispatchEvent(new BlobEvent('dataavailable', { data: new Blob(['test']) }));
          this.dispatchEvent(new Event('stop'));
        });
      }
    };
  }, failure);
}

const events = page => page.evaluate(() => window.microphoneEvents);
const actions = page => events(page).then(entries => entries.map(([action]) => action));

for (const [failure, message] of [
  [null, '마이크를 사용할 수 있습니다.'],
  ['NotAllowedError', '마이크 권한이 거부되었습니다.'],
  ['NotFoundError', '마이크를 찾을 수 없습니다.'],
]) {
  test(`TC-01 microphone check handles ${failure ?? 'success'}`, async ({ page }) => {
    await simulateMicrophone(page, failure);
    await page.goto('/');
    await page.getByRole('button', { name: '테스트 시작' }).click();
    await expect(page.locator('#microphone-status')).toContainText(message);
    const expected = [['request', { audio: true }]];
    if (!failure) expected.push(['release']);
    expect(await events(page)).toEqual(expected);
  });
}

for (const automatic of [false, true]) {
  test(`TC-02–04 records and releases on ${automatic ? 'automatic' : 'manual'} transitions`, async ({ page }) => {
    await simulateMicrophone(page);
    await page.clock.install();
    await page.goto('/interview.html?seconds=120');
    await expect(page.locator('#phase')).toHaveText('준비');
    expect(await actions(page)).toEqual(['request']);

    if (automatic) await page.clock.fastForward(10_100);
    else await page.getByRole('button', { name: '바로 답변' }).click();
    await expect(page.locator('#capture')).toHaveText('답변 녹음 중');
    expect(await actions(page)).toEqual(['request', 'start']);

    if (automatic) {
      // Trigger the timer and a button event in the same browser turn.
      await page.clock.runFor(119_950);
      await Promise.all([
        page.clock.fastForward(150),
        page.locator('#answer-action').dispatchEvent('click'),
      ]);
    } else {
      await page.getByRole('button', { name: '답변 완료' }).click();
    }
    await expect(page.locator('#question-number')).toHaveText('2번 질문');
    await expect(page.locator('#recording-summary')).toContainText('audio/webm;codecs=opus · 4바이트');
    expect(await actions(page)).toEqual(['request', 'start', 'stop', 'release', 'request']);

    const id = new URL(page.url()).searchParams.get('id');
    const response = await page.request.get(`/api/interviews/${id}`);
    expect(await response.json()).toMatchObject({ acceptedAnswers: 1 });
    await page.getByRole('button', { name: '면접 종료' }).click();
    await expect(page.locator('#phase')).toHaveText('면접을 직접 종료했습니다.');
    expect(await actions(page)).toEqual(['request', 'start', 'stop', 'release', 'request', 'release']);
    await expect(page.locator('#recording-summary')).toBeHidden();
  });
}

test('TC-04 releases the live microphone on page exit', async ({ page }) => {
  await simulateMicrophone(page);
  await page.goto('/interview.html?seconds=60');
  await page.getByRole('button', { name: '바로 답변' }).click();
  await expect(page.locator('#capture')).toHaveText('답변 녹음 중');
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide')));
  expect(await actions(page)).toEqual(['request', 'start', 'stop', 'release']);
  await expect(page.locator('#recording-summary')).toBeHidden();
});

test('TC-04 releases permission granted after the interview ends', async ({ page }) => {
  await page.addInitScript(() => {
    window.trackReleased = false;
    navigator.mediaDevices.getUserMedia = () => new Promise(resolve => {
      window.grantMicrophone = () => resolve({
        getTracks: () => [{ stop: () => { window.trackReleased = true; } }],
      });
    });
  });
  await page.goto('/interview.html?seconds=60');
  await page.getByRole('button', { name: '면접 종료' }).click();
  await expect(page.locator('#phase')).toHaveText('면접을 직접 종료했습니다.');
  await page.evaluate(() => window.grantMicrophone());
  await expect.poll(() => page.evaluate(() => window.trackReleased)).toBe(true);
  await expect(page.locator('#recording-summary')).toBeHidden();
});
