import { closeMicrophone, createLowLevelWarning, monitorMicrophone, openMicrophone, showMicrophoneLevel } from './microphone.js';

const testMicrophone = document.querySelector('#test-microphone');
const microphoneStatus = document.querySelector('#microphone-status');
const volume = document.querySelector('#setup-volume');
const volumeStatus = document.querySelector('#setup-volume-status');
const idleMessage = microphoneStatus.textContent;
let check;

function showVolumeStatus(message) {
  if (volumeStatus.textContent !== message) volumeStatus.textContent = message;
}

function stopCheck(message = idleMessage) {
  const attempt = check;
  check = undefined;
  attempt?.stopMonitoring?.();
  closeMicrophone(attempt?.stream);
  showMicrophoneLevel(volume, 0);
  showVolumeStatus('');
  testMicrophone.textContent = '테스트 시작';
  microphoneStatus.textContent = message;
}

testMicrophone.addEventListener('click', async () => {
  if (check) {
    stopCheck();
    return;
  }
  const attempt = {};
  check = attempt;
  testMicrophone.textContent = '테스트 종료';
  microphoneStatus.textContent = '마이크 권한을 확인하는 중입니다.';
  let stream;
  try {
    stream = await openMicrophone();
  } catch (error) {
    if (check === attempt) stopCheck(error.message);
    return;
  }
  if (check !== attempt) {
    closeMicrophone(stream);
    return;
  }
  attempt.stream = stream;
  try {
    attempt.lowLevelWarning = createLowLevelWarning();
    attempt.stopMonitoring = monitorMicrophone(stream, (level, now) => {
      showMicrophoneLevel(volume, level);
      const warning = attempt.lowLevelWarning(level, now);
      showVolumeStatus(warning ? '마이크 입력이 작습니다.' : '');
    }, message => stopCheck(message));
    microphoneStatus.textContent = '마이크를 사용할 수 있습니다.';
  } catch {
    stopCheck('마이크 음량을 측정할 수 없습니다.');
  }
});
window.addEventListener('pagehide', () => stopCheck());

const form = document.querySelector('#setup');
const application = document.querySelector('#application');
const companyRole = document.querySelector('#company-role');
const portfolio = document.querySelector('#portfolio');
const requiredFiles = [application, companyRole];
const startSubmit = document.querySelector('#start-submit');
const documentCheckStatus = document.querySelector('#document-check-status');
const companyRoleSummary = document.querySelector('#company-role-summary');
const companyRoleCompany = document.querySelector('#company-role-company');
const companyRoleRole = document.querySelector('#company-role-role');

const fieldsByKey = { application, companyRole, portfolio };

const CHECK_DEBOUNCE_MS = 250;

let submitted = false;
let checkSeq = 0;
let currentCheck;
let latestCheckId;
let debounceTimer;

function showError(field, message) {
  const error = document.getElementById(`${field.id}-error`);
  error.textContent = message ?? '';
  error.hidden = !message;
  if (message) {
    field.setAttribute('aria-invalid', 'true');
  } else {
    field.removeAttribute('aria-invalid');
  }
}

function validateSetup() {
  const missing = requiredFiles.filter(field => field.files.length === 0);
  for (const field of requiredFiles) {
    showError(field, missing.includes(field) ? '필수 자료를 첨부하세요.' : undefined);
  }
  return missing[0];
}

function setStartEnabled(enabled) {
  startSubmit.disabled = !enabled;
}

function applyCheckResult(result) {
  latestCheckId = result.valid ? result.checkId : undefined;
  setStartEnabled(result.valid);
  for (const [key, field] of Object.entries(fieldsByKey)) {
    const messages = result.errors?.[key];
    showError(field, messages?.join(' '));
  }
  documentCheckStatus.textContent = result.errors?.general?.join(' ') ?? '';
  if (result.companyName && result.roleName) {
    companyRoleCompany.textContent = result.companyName;
    companyRoleRole.textContent = result.roleName;
    companyRoleSummary.hidden = false;
  } else {
    companyRoleSummary.hidden = true;
  }
}

async function runDocumentCheck() {
  const seq = ++checkSeq;
  currentCheck?.abort();
  const controller = new AbortController();
  currentCheck = controller;
  setStartEnabled(false);
  documentCheckStatus.textContent = '자료를 검사하는 중입니다.';

  const body = new FormData();
  if (application.files[0]) body.append('application', application.files[0]);
  if (companyRole.files[0]) body.append('companyRole', companyRole.files[0]);
  if (portfolio.files[0]) body.append('portfolio', portfolio.files[0]);

  let response;
  try {
    response = await fetch('/api/documents/check', { method: 'POST', body, signal: controller.signal });
  } catch {
    if (controller.signal.aborted || seq !== checkSeq) return;
    documentCheckStatus.textContent = '자료를 검사하지 못했습니다. 잠시 후 다시 시도하세요.';
    return;
  }
  if (controller.signal.aborted || seq !== checkSeq) return;
  const result = await response.json();
  if (seq !== checkSeq) return;
  applyCheckResult(result);
}

// 연이은 첨부·교체·삭제를 하나의 요청으로 모아, 같은 호출이 서로 다른 순서로 서버에 도착해
// 최신 슬롯을 덮어쓰는 일을 방지한다.
function scheduleDocumentCheck() {
  clearTimeout(debounceTimer);
  setStartEnabled(false);
  debounceTimer = setTimeout(() => void runDocumentCheck(), CHECK_DEBOUNCE_MS);
}

for (const field of [application, companyRole, portfolio]) {
  const list = document.getElementById(`${field.id}-files`);
  field.addEventListener('change', () => {
    list.replaceChildren(...Array.from(field.files, (file, index) => {
      const item = document.createElement('li');
      const filename = document.createElement('span');
      filename.textContent = file.name;

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'setup-file-remove';
      remove.textContent = '×';
      remove.setAttribute('aria-label', `${file.name} 삭제`);
      remove.addEventListener('click', () => {
        const remaining = new DataTransfer();
        Array.from(field.files).forEach((selected, position) => {
          if (position !== index) remaining.items.add(selected);
        });
        field.files = remaining.files;
        field.dispatchEvent(new Event('change'));
        const next = list.querySelectorAll('button');
        (next[index] ?? next[index - 1] ?? field).focus();
      });
      item.append(filename, remove);
      return item;
    }));
    if (submitted) validateSetup();
    scheduleDocumentCheck();
  });
}

form.addEventListener('submit', event => {
  event.preventDefault();
  submitted = true;
  const invalidField = validateSetup();
  if (invalidField) {
    invalidField.focus();
    return;
  }
  if (!latestCheckId) return;
  const seconds = form.querySelector('input[name="seconds"]:checked').value;
  location.href = `/interview.html?seconds=${encodeURIComponent(seconds)}&checkId=${encodeURIComponent(latestCheckId)}`;
});

form.noValidate = true;
