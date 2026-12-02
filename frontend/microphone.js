export async function openMicrophone() {
  if (!navigator.mediaDevices?.getUserMedia || !globalThis.MediaRecorder) {
    throw new Error('이 브라우저에서는 마이크 녹음을 지원하지 않습니다.');
  }
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (error) {
    if (error.name === 'NotAllowedError') {
      throw new Error('마이크 권한이 거부되었습니다. 브라우저 설정에서 허용해 주세요.');
    }
    if (error.name === 'NotFoundError') {
      throw new Error('마이크를 찾을 수 없습니다. 연결 상태를 확인해 주세요.');
    }
    throw new Error('마이크를 사용할 수 없습니다. 장치 상태를 확인해 주세요.');
  }
}

export function closeMicrophone(stream) {
  stream?.getTracks().forEach(track => track.stop());
}

export function createRecorder(stream) {
  const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']
    .find(type => MediaRecorder.isTypeSupported(type));
  return new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
}

// Initial values for desktop Chrome validation. The scale is relative to digital full scale.
const recommendedLevel = 0.025;
const meterMaximum = 0.2;
const sampleInterval = 50;
const measurementError = '마이크 음량을 측정할 수 없습니다.';

export function showMicrophoneLevel(meter, level) {
  const percent = Math.round(Math.min(1, level / meterMaximum) * 100);
  meter.style.setProperty('--level', `${percent}%`);
  meter.style.setProperty('--recommended-level', `${recommendedLevel / meterMaximum * 100}%`);
  if (meter.getAttribute('aria-valuenow') !== String(percent)) {
    meter.setAttribute('aria-valuenow', percent);
  }
}

export function monitorMicrophone(stream, onSample, onError) {
  const tracks = stream.getAudioTracks();
  const context = new AudioContext();
  let interval;
  let source;
  let analyser;
  let stopped = false;

  const stop = () => {
    if (stopped) return;
    stopped = true;
    clearInterval(interval);
    document.removeEventListener('click', resume, true);
    for (const track of tracks) track.removeEventListener('ended', fail);
    source?.disconnect();
    analyser?.disconnect();
    if (context.state !== 'closed') void context.close().catch(() => {});
  };
  function fail() {
    if (stopped) return;
    stop();
    onError(measurementError);
  }
  function resume() {
    if (context.state === 'suspended') {
      void context.resume().catch(() => {
        fail();
      });
    }
  }

  try {
    source = context.createMediaStreamSource(stream);
    analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    source.connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    for (const track of tracks) track.addEventListener('ended', fail);
    document.addEventListener('click', resume, true);
    resume();
    interval = setInterval(() => {
      if (context.state !== 'running') return;
      try {
        analyser.getFloatTimeDomainData(samples);
      } catch {
        fail();
        return;
      }
      let squares = 0;
      for (const sample of samples) squares += sample * sample;
      onSample(Math.sqrt(squares / samples.length), performance.now());
    }, sampleInterval);
    return stop;
  } catch (error) {
    stop();
    throw error;
  }
}

export function createLowLevelWarning() {
  let lastSample;
  let since;
  let previousLow;
  let warning = false;

  return (level, now) => {
    const low = level < recommendedLevel;
    // Time without samples cannot establish continuous low input or recovery.
    if (low !== previousLow || now - lastSample >= 3 * sampleInterval) since = now;
    previousLow = low;
    lastSample = now;
    if (low !== warning && now - since >= (low ? 3000 : 500)) warning = low;
    return warning;
  };
}
