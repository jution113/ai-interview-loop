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
