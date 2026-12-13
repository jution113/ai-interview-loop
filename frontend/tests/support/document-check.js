// 가상 지원 자료로 유효한 문서 검사 결과를 만들어 면접 시작에 필요한 checkId를 얻는다.

const VALID_APPLICATION = { name: 'application.txt', mimeType: 'text/plain', buffer: Buffer.from('자기소개서 본문입니다.') };
const VALID_COMPANY_ROLE = {
  name: 'company-role.txt',
  mimeType: 'text/plain',
  buffer: Buffer.from('기업명: 테스트 기업\n직무명: 테스트 직무\n'),
};

export async function obtainCheckId(page, overrides = {}) {
  const response = await page.request.post('/api/documents/check', {
    multipart: { application: VALID_APPLICATION, companyRole: VALID_COMPANY_ROLE, ...overrides },
  });
  const body = await response.json();
  return body.checkId;
}

export async function gotoInterview(page, path) {
  const checkId = await obtainCheckId(page);
  const separator = path.includes('?') ? '&' : '?';
  await page.goto(`${path}${separator}checkId=${encodeURIComponent(checkId)}`);
}
