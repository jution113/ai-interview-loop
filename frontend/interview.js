import { simulateStt } from './mock-stt.js';
import { closeMicrophone, createLowLevelWarning, createRecorder, monitorMicrophone,
  openMicrophone, showMicrophoneLevel } from './microphone.js';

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
const volume = document.querySelector('#interview-volume');
const volumeStatus = document.querySelector('#volume-status');
const recordingSummary = document.querySelector('#recording-summary');
const analysisControls = document.querySelector('#analysis-controls');
const analysisStatus = document.querySelector('#analysis-status');
const retryAnalysis = document.querySelector('#retry-analysis');
const skipAnalysis = document.querySelector('#skip-analysis');
const endAnalysis = document.querySelector('#end-analysis');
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
let analysis;
let failNextAnalysis = params.get('stt') === 'fail-once';
let leaving = false;

function showVolumeStatus(message) {
  if (volumeStatus.textContent !== message) volumeStatus.textContent = message;
  volumeStatus.hidden = !message;
}

async function prepareAudio(questionNumber) {
  const attempt = { questionNumber };
  audio = attempt;
  capture.textContent = '';
  showVolumeStatus('마이크 연결을 확인하는 중입니다.');
  let stream;
  try {
    stream = await openMicrophone();
  } catch (error) {
    if (audio === attempt) showVolumeStatus(error.message);
    return;
  }
  if (audio !== attempt) {
    closeMicrophone(stream);
    return;
  }
  attempt.stream = stream;
  showVolumeStatus('');
  try {
    attempt.stopMonitoring = monitorMicrophone(stream, (level, now) => {
      showMicrophoneLevel(volume, level);
      const warning = attempt.lowLevelWarning?.(level, now);
      showVolumeStatus(warning ? '마이크 입력이 작습니다. 마이크를 확인하고 조금 더 큰 목소리로 답변해 주세요.' : '');
    }, message => {
      showMicrophoneLevel(volume, 0);
      showVolumeStatus(message);
    });
  } catch {
    showVolumeStatus('마이크 음량을 측정할 수 없습니다.');
  }
  if (state.phase === 'ANSWERING') startRecording(attempt);
}

function startRecording(attempt) {
  if (!attempt?.stream || attempt.recorder) return;
  try {
    const recorder = createRecorder(attempt.stream);
    const chunks = [];
    recorder.addEventListener('dataavailable', event => {
      if (event.data.size) chunks.push(event.data);
    });
    const stopped = Promise.withResolvers();
    recorder.addEventListener('stop', () => {
      stopped.resolve(chunks.length ? new Blob(chunks, { type: recorder.mimeType }) : null);
    }, { once: true });
    recorder.addEventListener('error', () => {
      stopped.resolve(null);
      if (audio !== attempt) return;
      stopAudio();
      capture.textContent = '답변을 녹음하지 못했습니다.';
    }, { once: true });
    attempt.stopped = stopped.promise;
    recorder.start();
    attempt.recorder = recorder;
    attempt.lowLevelWarning = createLowLevelWarning();
    capture.textContent = '답변 녹음 중';
  } catch {
    stopAudio();
    capture.textContent = '답변을 녹음하지 못했습니다.';
  }
}

function stopAudio() {
  const attempt = audio;
  audio = undefined;
  attempt?.stopMonitoring?.();
  showMicrophoneLevel(volume, 0);
  showVolumeStatus('');
  try {
    if (attempt?.recorder?.state === 'recording') attempt.recorder.stop();
  } finally {
    closeMicrophone(attempt?.stream);
  }
  return attempt?.recorder ? attempt.stopped : Promise.resolve(null);
}

function discardAnalysis() {
  analysis?.controller.abort();
  if (analysis) analysis.recording = null;
  analysis = undefined;
}

function showAnalysis(message, { retry = false, skip = false } = {}) {
  analysisStatus.textContent = message;
  retryAnalysis.hidden = !retry;
  skipAnalysis.hidden = !skip;
}

function isCurrent(job) {
  return analysis === job && !job.controller.signal.aborted && !leaving;
}

async function analyze(job) {
  if (!isCurrent(job) || job.running || pending || !requestError.hidden) return;
  job.running = true;
  showAnalysis('답변 음성을 처리하는 중입니다.');
  try {
    if (!job.outcome) {
      const fail = failNextAnalysis;
      failNextAnalysis = false;
      await simulateStt(job.recording, { signal: job.controller.signal, fail });
      if (!isCurrent(job)) return;
      job.recording = null;
      job.outcome = 'ANALYSIS_COMPLETED';
    }
    await update(() => postEvent(job.outcome));
  } catch {
    if (isCurrent(job)) showAnalysis('음성 변환에 실패했습니다.', { retry: true, skip: true });
  } finally {
    job.running = false;
  }
}

function resumeAnalysis() {
  if (leaving || state.phase !== 'ANALYZING') return;
  if (!analysis) {
    showAnalysis('이 페이지에 녹음본이 없습니다. 건너뛰거나 면접을 종료해 주세요.', { skip: true });
    return;
  }
  if (analysis.outcome) {
    void analyze(analysis);
  } else if (analysis.status === 'missing') {
    showAnalysis('녹음본을 사용할 수 없습니다. 건너뛰거나 면접을 종료해 주세요.', { skip: true });
  } else if (analysis.status === 'ready') {
    const job = analysis;
    job.status = 'started';
    void analyze(job);
  }
}

async function prepareAnalysis(recording, job) {
  const blob = await recording;
  if (!isCurrent(job)) return;
  job.recording = blob?.size ? blob : null;
  job.status = job.recording ? 'ready' : 'missing';
  if (job.recording) {
    // Keep only size and format for the existing recording summary.
    recordingSummary.textContent = `최근 녹음 · ${blob.type || '형식 미확인'} · ${blob.size.toLocaleString('ko-KR')}바이트`;
    recordingSummary.hidden = false;
  }
  if (state.phase === 'ANALYZING') resumeAnalysis();
}

function updateAudio(preparing, answering) {
  capture.hidden = !answering;
  if (analysis && (analysis.questionNumber !== state.questionNumber ||
      (!answering && state.phase !== 'ANALYZING'))) {
    discardAnalysis();
  }
  if (state.phase === 'ENDED' || state.phase === 'INTERRUPTED') recordingSummary.hidden = true;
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
  analysisControls.hidden = state.phase !== 'ANALYZING';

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
  answerAction.disabled = end.disabled = endAnalysis.disabled = retry.disabled = true;
  requestError.hidden = retry.hidden = true;
  try {
    const current = await load();
    if (!leaving) render(current);
  } catch (error) {
    clearInterval(interval);
    stopAudio();
    requestError.textContent = error.message;
    requestError.hidden = retry.hidden = false;
  } finally {
    pending = false;
    retry.disabled = false;
    end.disabled = !requestError.hidden;
    endAnalysis.disabled = false;
    answerAction.disabled = !requestError.hidden;
  }
  if (requestError.hidden) resumeAnalysis();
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
  if (pending || leaving) return;
  if ((event === 'FINISH_ANSWER' || event === 'ANSWER_EXPIRED') && state.phase === 'ANSWERING') {
    if (!analysis) {
      recordingClosedFor = state.questionNumber;
      analysis = { controller: new AbortController(), questionNumber: state.questionNumber };
      showAnalysis('녹음본을 준비하는 중입니다.');
      void prepareAnalysis(stopAudio(), analysis);
    }
    capture.textContent = '녹음을 종료했습니다.';
  }
  if (event === 'END_INTERVIEW') {
    recordingClosedFor = state.questionNumber;
    stopAudio();
    discardAnalysis();
    recordingSummary.hidden = true;
  }
  return update(() => postEvent(event));
}

answerAction.addEventListener('click', () => {
  const action = nextActions[state.phase];
  if (action) void send(action[1]);
});
end.addEventListener('click', () => void send('END_INTERVIEW'));
endAnalysis.addEventListener('click', () => void send('END_INTERVIEW'));
retryAnalysis.addEventListener('click', () => {
  if (analysis) void analyze(analysis);
});
skipAnalysis.addEventListener('click', () => {
  if (pending || state.phase !== 'ANALYZING') return;
  discardAnalysis();
  recordingSummary.hidden = true;
  analysis = {
    controller: new AbortController(),
    questionNumber: state.questionNumber,
    outcome: 'ANALYSIS_SKIPPED',
  };
  void analyze(analysis);
});
retry.addEventListener('click', () => void sync());
window.addEventListener('pagehide', () => {
  leaving = true;
  stopAudio();
  discardAnalysis();
  recordingSummary.hidden = true;
});
window.addEventListener('pageshow', event => {
  if (!event.persisted) return;
  leaving = false;
  void sync();
});
void sync();
