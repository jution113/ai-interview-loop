// This adapter only simulates completion. It does not inspect or send the audio.
export async function simulateStt(recording, { signal, fail }) {
  signal.throwIfAborted();
  if (!recording?.size || fail) throw new Error('음성 변환에 실패했습니다.');
}
