import { closeMicrophone, createRecorder, openMicrophone } from './microphone.js';

const labels = {
  PREPARING: '준비',
  ANSWERING: '답변',
  ANALYZING: '분석',
  COMPLETED: '면접을 완료했습니다.',
  ENDED: '면접을 직접 종료했습니다.',
  INTERRUPTED: '오류로 면접이 중단되었습니다.',
};

const nextActions = {
  PREPARING: ['바로 답변', 'START_ANSWER'],
  ANSWERING: ['답변 완료', 'FINISH_ANSWER'],
};

const params = new URLSearchParams(location.search);
const api = '/api/interviews';
const phase = document.querySelector('#phase');
const questionPanel = document.querySelector('#question-panel');
const questionNumber = document.querySelector('#question-number');
const question = document.querySelector('#question');
const timer = document.querySelector('#timer');
const capture = document.querySelector('#capture');
const recordingSummary = document.querySelector('#recording-summary');
const evaluation = document.querySelector('#evaluation');
const requestError = document.querySelector('#request-error');
const answerAction = document.querySelector('#answer-action');
const end = document.querySelector('#end');
const retry = document.querySelector('#retry');

let id = params.get('id');
let state;
let interval;
let pending = false;
let audio;
let recordingClosedFor;
let latestRecording;
let retainedAttempt;
let leaving = false;

async function prepareAudio(questionNumber) {
  const attempt = { questionNumber };
  audio = attempt;
  capture.textContent = '마이크 연결을 확인하는 중입니다.';
  try {
    const stream = await openMicrophone();
    if (audio !== attempt) {
      closeMicrophone(stream);
      return;
    }
    attempt.stream = stream;
    if (state.phase === 'ANSWERING') startRecording(attempt);
  } catch (error) {
    if (audio === attempt) capture.textContent = error.message;
  }
}

function startRecording(attempt) {
  if (!attempt?.stream || attempt.recorder) return;
  try {
    const recorder = createRecorder(attempt.stream);
    const chunks = [];
    recorder.addEventListener('dataavailable', event => {
      if (event.data.size) chunks.push(event.data);
    });
    recorder.addEventListener('stop', () => {
      if (retainedAttempt !== attempt) return;
      retainedAttempt = undefined;
      if (chunks.length) {
        latestRecording = new Blob(chunks, { type: recorder.mimeType });
        recordingSummary.textContent = `최근 녹음 · ${latestRecording.type || '형식 미확인'} · ${latestRecording.size.toLocaleString('ko-KR')}바이트`;
        recordingSummary.hidden = false;
      }
    }, { once: true });
    recorder.addEventListener('error', () => {
      if (audio !== attempt) return;
      stopAudio();
      capture.textContent = '답변을 녹음하지 못했습니다.';
    }, { once: true });
    recorder.start();
    attempt.recorder = recorder;
    capture.textContent = '답변 녹음 중';
  } catch {
    stopAudio();
    capture.textContent = '답변을 녹음하지 못했습니다.';
  }
}

function stopAudio(keep = false) {
  const attempt = audio;
  audio = undefined;
  if (!attempt) return;
  if (keep && attempt.recorder) retainedAttempt = attempt;
  try {
    if (attempt.recorder?.state === 'recording') attempt.recorder.stop();
  } finally {
    closeMicrophone(attempt.stream);
  }
}

function discardRecording() {
  retainedAttempt = undefined;
  latestRecording = undefined;
  recordingSummary.hidden = true;
}

function updateAudio(preparing, answering) {
  capture.hidden = !answering;
  if (state.phase === 'ENDED' || state.phase === 'INTERRUPTED') discardRecording();
  if (leaving || (!preparing && !answering)) {
    stopAudio();
    return;
  }
  if (recordingClosedFor === state.questionNumber) return;
  if (audio?.questionNumber !== state.questionNumber) {
    stopAudio();
    void prepareAudio(state.questionNumber);
  }
  if (answering) startRecording(audio);
}

async function request(path, body) {
  const response = await fetch(path, body === undefined ? undefined : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(response.status === 404
      ? '이 면접을 찾을 수 없습니다. 설정 화면에서 새로 시작하세요.'
      : '면접 상태를 확인하지 못했습니다. 다시 확인해 주세요.');
  }
  return response.json();
}

function render(current) {
  state = current;
  clearInterval(interval);

  const action = nextActions[state.phase];
  phase.textContent = labels[state.phase];
  const preparing = state.phase === 'PREPARING';
  const answering = state.phase === 'ANSWERING';
  answerAction.hidden = !preparing && !answering;
  if (!answerAction.hidden) answerAction.textContent = action[0];
  questionPanel.hidden = !action;
  questionNumber.textContent = `${state.questionNumber}번 질문`;
  question.textContent = state.question;
  updateAudio(preparing, answering);
  evaluation.hidden = state.evaluation !== 'REQUESTED';
  end.hidden = questionPanel.hidden;

  timer.hidden = state.remainingMillis === null;
  if (!timer.hidden) {
    const deadline = performance.now() + state.remainingMillis;
    const expiration = state.phase === 'PREPARING' ? 'PREPARATION_EXPIRED' : 'ANSWER_EXPIRED';
    const tick = () => {
      const remaining = Math.max(0, deadline - performance.now());
      const seconds = Math.ceil(remaining / 1000);
      const minutes = String(Math.floor(seconds / 60)).padStart(2, '0');
      timer.textContent = `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
      timer.dataset.warning = preparing && seconds >= 1 && seconds <= 3 ? String(seconds) : '';
      if (remaining === 0 && !pending) {
        clearInterval(interval);
        void send(expiration);
      }
    };
    tick();
    interval = setInterval(tick, 100);
  }
}

async function update(load) {
  if (pending) return;
  pending = true;
  answerAction.disabled = end.disabled = retry.disabled = true;
  requestError.hidden = retry.hidden = true;
  try {
    render(await load());
    if (state.phase === 'ANALYZING') {
      render(await postEvent('ANALYSIS_COMPLETED'));
    }
  } catch (error) {
    clearInterval(interval);
    stopAudio();
    requestError.textContent = error.message;
    requestError.hidden = retry.hidden = false;
  } finally {
    pending = false;
    retry.disabled = false;
    end.disabled = !requestError.hidden;
    answerAction.disabled = !requestError.hidden;
  }
}

function sync() {
  return update(async () => {
    if (id) return request(`${api}/${encodeURIComponent(id)}`);
    const started = await request(api, { answerSeconds: Number(params.get('seconds')) });
    id = started.id;
    history.replaceState(null, '', `/interview.html?id=${id}`);
    return started;
  });
}

function postEvent(event) {
  return request(`${api}/${encodeURIComponent(id)}/events`, { event, version: state.version });
}

function send(event) {
  if (pending) return;
  if (event === 'FINISH_ANSWER' || event === 'ANSWER_EXPIRED' || event === 'END_INTERVIEW') {
    recordingClosedFor = state.questionNumber;
    stopAudio(event !== 'END_INTERVIEW');
    if (event === 'END_INTERVIEW') discardRecording();
    capture.textContent = '녹음을 종료했습니다.';
  }
  return update(() => postEvent(event));
}

answerAction.addEventListener('click', () => void send(nextActions[state.phase][1]));
end.addEventListener('click', () => void send('END_INTERVIEW'));
retry.addEventListener('click', () => void sync());
window.addEventListener('pagehide', () => {
  leaving = true;
  stopAudio();
  discardRecording();
});
window.addEventListener('pageshow', event => {
  if (!event.persisted) return;
  leaving = false;
  void sync();
});
void sync();
