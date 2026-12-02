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
const research = document.querySelector('#research');
const portfolio = document.querySelector('#portfolio');
const requiredFiles = [application, research];

let submitted = false;

function showError(field, invalid) {
  const error = document.getElementById(`${field.id}-error`);
  error.hidden = !invalid;
  if (invalid) {
    field.setAttribute('aria-invalid', 'true');
  } else {
    field.removeAttribute('aria-invalid');
  }
}

function validateSetup() {
  const missing = requiredFiles.filter(field => field.files.length === 0);
  for (const field of requiredFiles) {
    showError(field, missing.includes(field));
  }
  return missing[0];
}

for (const field of [...requiredFiles, portfolio]) {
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
  });
}

form.addEventListener('submit', event => {
  submitted = true;
  const invalidField = validateSetup();
  if (invalidField) {
    event.preventDefault();
    invalidField.focus();
  }
});

form.noValidate = true;
