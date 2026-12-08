import { expect, test } from '@playwright/test';
import { createLowLevelWarning } from '../microphone.js';
import { gotoInterview } from './support/document-check.js';

async function simulateMicrophone(page, failure) {
  await page.addInitScript(errorName => {
    const events = [];
    window.microphoneEvents = events;
    navigator.mediaDevices.getUserMedia = async constraints => {
      events.push(['request', constraints]);
      if (errorName) throw new DOMException('', errorName);
      const track = new EventTarget();
      track.stop = () => events.push(['release']);
      return { getTracks: () => [track], getAudioTracks: () => [track] };
    };
    window.microphoneSample = 0.1;
    window.meterClosed = 0;
    window.AudioContext = class {
      state = 'running';
      createMediaStreamSource() {
        if (window.failMeter) throw new Error('measurement unavailable');
        return { connect() {}, disconnect() {} };
      }
      createAnalyser() {
        return {
          disconnect() {},
          getFloatTimeDomainData(samples) { samples.fill(window.microphoneSample); },
        };
      }
      async close() {
        this.state = 'closed';
        window.meterClosed++;
      }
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
    if (!failure) {
      await expect(page.locator('#setup-volume')).toHaveAttribute('aria-valuenow', '50');
      await page.getByRole('button', { name: '테스트 종료' }).click();
      await expect(page.locator('#setup-volume')).toHaveAttribute('aria-valuenow', '0');
      expect(await page.evaluate(() => window.meterClosed)).toBe(1);
      expected.push(['release']);
    }
    expect(await events(page)).toEqual(expected);
  });
}

test('Issue #19 setup mic check warns on sustained low volume and clears on recovery', async ({ page }) => {
  await simulateMicrophone(page);
  await page.clock.install();
  await page.goto('/');
  const status = page.locator('#setup-volume-status');
  await page.getByRole('button', { name: '테스트 시작' }).click();
  await expect(page.locator('#setup-volume')).toHaveAttribute('aria-valuenow', '50');
  await expect(status).toBeHidden();

  await page.evaluate(() => { window.microphoneSample = 0; });
  await page.clock.runFor(3100);
  await expect(status).toContainText('마이크 입력이 작습니다.');

  await page.evaluate(() => { window.microphoneSample = 0.1; });
  await page.clock.runFor(600);
  await expect(status).toBeHidden();

  await page.evaluate(() => { window.microphoneSample = 0; });
  await page.clock.runFor(3100);
  await expect(status).toBeVisible();
  await page.getByRole('button', { name: '테스트 종료' }).click();
  await expect(status).toBeHidden();
});

for (const automatic of [false, true]) {
  test(`TC-02–04 records and releases on ${automatic ? 'automatic' : 'manual'} transitions`, async ({ page }) => {
    await simulateMicrophone(page);
    await page.clock.install();
    await gotoInterview(page, '/interview.html?seconds=120');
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
  await gotoInterview(page, '/interview.html?seconds=60');
  await page.getByRole('button', { name: '바로 답변' }).click();
  await expect(page.locator('#capture')).toHaveText('답변 녹음 중');
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide')));
  expect(await actions(page)).toEqual(['request', 'start', 'stop', 'release']);
  expect(await page.evaluate(() => window.meterClosed)).toBe(1);
  await expect(page.locator('#recording-summary')).toBeHidden();
});

test('Issue #19 TC-01–03: monitors preparation and warns only on sustained low answer input', async ({ page }) => {
  await simulateMicrophone(page);
  await page.clock.install();
  await gotoInterview(page, '/interview.html?seconds=60');
  const meter = page.locator('#interview-volume');
  const status = page.locator('#volume-status');
  await expect(meter).toHaveAttribute('aria-valuenow', '50');
  const sample = value => page.evaluate(level => { window.microphoneSample = level; }, value);
  await sample(0);
  await page.clock.runFor(3500);
  await expect(meter).toHaveAttribute('aria-valuenow', '0');
  await expect(status).toBeHidden();
  expect(await actions(page)).toEqual(['request']);

  await page.getByRole('button', { name: '바로 답변' }).click();
  await expect(page.locator('#capture')).toHaveText('답변 녹음 중');
  await page.clock.runFor(1000);
  await expect(status).toBeHidden();
  await sample(0.1);
  await page.clock.runFor(100);
  await sample(0.01);
  await page.clock.runFor(3100);
  await expect(status).toContainText('마이크 입력이 작습니다.');
  await sample(0.18);
  await page.clock.runFor(100);
  await sample(0);
  await page.clock.runFor(100);
  await expect(status).toBeVisible();
  await sample(0.1);
  await page.clock.runFor(600);
  await expect(status).toBeHidden();
  await sample(0);
  await page.clock.runFor(3100);
  await expect(status).toBeVisible();
  await expect(page.locator('#timer')).not.toHaveText('01:00');
  await page.getByRole('button', { name: '답변 완료' }).click();
  await expect(page.locator('#question-number')).toHaveText('2번 질문');
  await expect(status).toBeHidden();
  expect(await page.evaluate(() => window.meterClosed)).toBe(1);
});

test('Issue #19 TC-04: measurement failure leaves answer recording available', async ({ page }) => {
  await simulateMicrophone(page);
  await page.addInitScript(() => { window.failMeter = true; });
  await gotoInterview(page, '/interview.html?seconds=60');
  await expect(page.locator('#volume-status')).toHaveText('마이크 음량을 측정할 수 없습니다.');
  await page.getByRole('button', { name: '바로 답변' }).click();
  await expect(page.locator('#capture')).toHaveText('답변 녹음 중');
  await page.getByRole('button', { name: '면접 종료' }).click();
  await expect(page.locator('#volume-status')).toBeHidden();
  expect(await actions(page)).toEqual(['request', 'start', 'stop', 'release']);
});

test('Issue #19 TC-02–03: warning and recovery start at their continuous-time boundaries', () => {
  const warning = createLowLevelWarning();
  for (let now = 0; now < 3000; now += 50) expect(warning(0, now)).toBe(false);
  expect(warning(0, 3000)).toBe(true);
  for (let now = 3050; now < 3550; now += 50) expect(warning(0.025, now)).toBe(true);
  expect(warning(0.025, 3550)).toBe(false);
  expect(warning(0, 3600)).toBe(false);
  expect(warning(0, 7000)).toBe(false);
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
  await gotoInterview(page, '/interview.html?seconds=60');
  await page.getByRole('button', { name: '면접 종료' }).click();
  await expect(page.locator('#phase')).toHaveText('면접을 직접 종료했습니다.');
  await page.evaluate(() => window.grantMicrophone());
  await expect.poll(() => page.evaluate(() => window.trackReleased)).toBe(true);
  await expect(page.locator('#recording-summary')).toBeHidden();
});
