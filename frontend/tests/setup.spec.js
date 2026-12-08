import { expect, test } from '@playwright/test';

function fakeFile(name, content = 'Fictional test material') {
  return { name, mimeType: 'text/plain', buffer: Buffer.from(content) };
}

function companyRoleFile(name = 'company-role.txt', company = '아이오 소프트', role = '백엔드 개발자') {
  return fakeFile(name, `기업명: ${company}\n직무명: ${role}\n`);
}

async function chooseRequiredFiles(page) {
  await page.locator('#application').setInputFiles(fakeFile('application.txt'));
  await page.locator('#company-role').setInputFiles(companyRoleFile());
}

function submit(page) {
  return page.getByRole('button', { name: '면접 시작' }).click();
}

const startButton = page => page.getByRole('button', { name: '면접 시작' });

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('TC-02 starts with both required files and no portfolio', async ({ page }) => {
  await expect(page.locator('#application')).toHaveAttribute('required', '');
  await expect(page.locator('#company-role')).toHaveAttribute('required', '');
  await expect(page.locator('#portfolio')).not.toHaveAttribute('required', '');
  await expect(page.getByText(/마이크 연결과 브라우저 권한/)).toBeVisible();
  await chooseRequiredFiles(page);
  await expect(startButton(page)).toBeEnabled();
  const [navigation] = await Promise.all([page.waitForNavigation(), submit(page)]);
  expect(navigation.url()).toMatch(/\/interview\.html\?seconds=60&checkId=/);
  await expect(page.locator('#phase')).toHaveText('준비');
  await expect(page).toHaveURL(/\/interview\.html\?id=/);
});

test('TC-02 downloads the company-role template', async ({ page }) => {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('link', { name: '작성 양식 다운로드' }).click(),
  ]);
  expect(download.suggestedFilename()).toContain('양식');
});

test('TC-02 shows the extracted company and role, and starts without a separate confirmation step', async ({ page }) => {
  await page.locator('#application').setInputFiles(fakeFile('application.txt'));
  await page.locator('#company-role').setInputFiles(companyRoleFile('company-role.txt', '아이오 소프트', '백엔드 개발자'));
  await expect(page.locator('#company-role-company')).toHaveText('아이오 소프트');
  await expect(page.locator('#company-role-role')).toHaveText('백엔드 개발자');
  // 기업·직무 확인을 위한 별도 버튼이나 단계는 없다.
  await expect(page.getByRole('button', { name: /^확인$/ })).toHaveCount(0);
  await expect(startButton(page)).toBeEnabled();
  await submit(page);
  await expect(page.locator('#phase')).toHaveText('준비');
});

test('company-role no longer accepts multiple files', async ({ page }) => {
  await expect(page.locator('#company-role')).not.toHaveAttribute('multiple', '');
});

test('clears an optional portfolio and starts with the required files', async ({ page }) => {
  const portfolio = page.locator('#portfolio');
  const clear = page.getByRole('button', { name: 'portfolio.txt 삭제' });
  await expect(clear).toBeHidden();
  await portfolio.setInputFiles(fakeFile('portfolio.txt'));
  await expect(clear).toBeVisible();
  await clear.click();
  await expect(portfolio).toHaveValue('');
  await expect(clear).toBeHidden();
  await chooseRequiredFiles(page);
  await expect(startButton(page)).toBeEnabled();
  await submit(page);
  await expect(page.locator('#phase')).toHaveText('준비');
});

for (const missing of ['application', 'company-role']) {
  test(`TC-03 blocks submission without ${missing}`, async ({ page }) => {
    await chooseRequiredFiles(page);
    await page.locator(`#${missing}`).setInputFiles([]);
    await expect(startButton(page)).toBeDisabled();
    await page.locator(`#${missing}-error`).waitFor();
    await expect(page).toHaveURL('/');
  });
}

test('marks required documents in red without a separate confirmation button', async ({ page }) => {
  for (const field of ['application', 'company-role']) {
    const label = page.locator(`label[for="${field}"] small`);
    await expect(label).toHaveText('필수');
    await expect(label).toHaveCSS('color', 'rgb(180, 35, 24)');
  }
  await expect(page.locator('label[for="portfolio"] small')).toHaveText('선택');
  await expect(page.getByRole('button', { name: /^확인$/ })).toHaveCount(0);
});

for (const seconds of [60, 90, 120]) {
  test(`applies the ${seconds}-second answer limit`, async ({ page }) => {
    const duration = page.getByRole('group', { name: '답변 제한 시간' });
    await expect(duration.getByRole('radio', { name: '60초 기본' })).toBeChecked();
    await expect(duration.getByRole('radio')).toHaveCount(3);
    await expect(page.getByText('질문 수')).toHaveCount(0);
    await chooseRequiredFiles(page);
    await expect(startButton(page)).toBeEnabled();
    if (seconds !== 60) await duration.getByRole('radio', { name: `${seconds}초` }).check();
    const [created] = await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === '/api/interviews' && response.status() === 201),
      submit(page),
    ]);
    const body = created.request().postDataJSON();
    expect(Object.keys(body).sort()).toEqual(['answerSeconds', 'checkId']);
    expect(body.answerSeconds).toBe(seconds);
    expect(body.checkId).toMatch(/^[0-9a-f-]{36}$/);
    await expect(page.locator('#phase')).toHaveText('준비');
  });
}

test('TC-05 blocks start when the company-role material has no explicit company or role line', async ({ page }) => {
  await page.locator('#application').setInputFiles(fakeFile('application.txt'));
  await page.locator('#company-role').setInputFiles(fakeFile('company-role.txt', '기업·직무 자료에 항목이 없습니다.'));
  await expect(startButton(page)).toBeDisabled();
  await expect(page.locator('#company-role-error')).not.toBeEmpty();
  await expect(page.locator('#company-role-summary')).toBeHidden();

  await page.locator('#company-role').setInputFiles(companyRoleFile());
  await expect(startButton(page)).toBeEnabled();
  await expect(page.locator('#company-role-error')).toBeEmpty();
});

test('TC-05 blocks start on an unsupported portfolio format and unblocks after removing it', async ({ page }) => {
  await chooseRequiredFiles(page);
  await expect(startButton(page)).toBeEnabled();
  await page.locator('#portfolio').setInputFiles({ name: 'portfolio.docx', mimeType: 'application/octet-stream', buffer: Buffer.from('본문') });
  await expect(startButton(page)).toBeDisabled();
  await expect(page.locator('#portfolio-error')).not.toBeEmpty();

  await page.getByRole('button', { name: 'portfolio.docx 삭제' }).click();
  await expect(startButton(page)).toBeEnabled();
});

test('TC-06 ignores a stale check response from a superseded request', async ({ page }) => {
  let checkCount = 0;
  await page.route('**/api/documents/check', async route => {
    checkCount++;
    if (checkCount === 1) {
      await new Promise(resolve => setTimeout(resolve, 600));
    }
    await route.continue();
  });

  await page.locator('#application').setInputFiles(fakeFile('application.txt'));
  await page.locator('#company-role').setInputFiles(fakeFile('company-role.txt', '항목이 없는 자료'));
  // 디바운스(250ms)가 끝나 첫(지연) 요청이 이미 전송된 뒤, 그 응답이 오기 전에 다시 바꾼다.
  await page.waitForTimeout(400);
  expect(checkCount).toBe(1);
  await page.locator('#company-role').setInputFiles(companyRoleFile());

  await expect(startButton(page)).toBeEnabled();
  await expect(page.locator('#company-role-company')).toHaveText('아이오 소프트');
  await expect(page.locator('#company-role-error')).toBeEmpty();
  expect(checkCount).toBe(2);
});

for (const field of ['application', 'company-role']) {
  test(`TC-07 blocks a removed ${field} and accepts its replacement`, async ({ page }) => {
    await chooseRequiredFiles(page);
    await expect(startButton(page)).toBeEnabled();
    await page.getByRole('button', { name: `${field === 'application' ? 'application.txt' : 'company-role.txt'} 삭제` }).click();
    await expect(startButton(page)).toBeDisabled();
    await expect(page).toHaveURL('/');

    if (field === 'application') {
      await page.locator('#application').setInputFiles(fakeFile('replacement.txt'));
    } else {
      await page.locator('#company-role').setInputFiles(companyRoleFile('replacement.txt'));
    }
    await expect(startButton(page)).toBeEnabled();
    await submit(page);
    await expect(page.locator('#phase')).toHaveText('준비');
  });
}

test('TC-08 masks the key without sending or persisting it', async ({ page, context }) => {
  const requests = [];
  page.on('request', request => requests.push(request));
  await chooseRequiredFiles(page);
  await expect(startButton(page)).toBeEnabled();
  await page.getByLabel('개인 API 키').fill('fictional-setup-test-key');
  await expect(page.getByLabel('개인 API 키')).toHaveAttribute('type', 'password');
  await submit(page);
  await expect(page.locator('#phase')).toHaveText('준비');
  const writes = requests.filter(request => request.method() !== 'GET');
  const paths = writes.map(request => new URL(request.url()).pathname);
  // 파일을 두 번 첨부하면 이전 검사 요청이 중단되고 새 요청이 나갈 수 있어 검사 호출은 여러 번일 수 있다.
  expect(paths.every(path => path === '/api/documents/check' || path === '/api/interviews')).toBe(true);
  expect(paths.filter(path => path === '/api/interviews')).toEqual(['/api/interviews']);
  for (const request of requests) {
    expect(request.url()).not.toContain('fictional-setup-test-key');
    expect(JSON.stringify(await request.allHeaders())).not.toContain('fictional-setup-test-key');
  }
  const storage = await context.storageState({ indexedDB: true });
  expect(JSON.stringify(storage)).not.toContain('fictional-setup-test-key');
  const sessionData = await page.evaluate(() => JSON.stringify(window.sessionStorage));
  expect(sessionData).not.toContain('fictional-setup-test-key');
});
