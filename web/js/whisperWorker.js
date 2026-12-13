import { pipeline, env } from '/vendor/whisper/lib/transformers.min.js';

env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = '/';
if (env.backends && env.backends.onnx && env.backends.onnx.wasm) {
  env.backends.onnx.wasm.wasmPaths = '/vendor/whisper/lib/';
  env.backends.onnx.wasm.numThreads = 1;
}

let transcriberPromise = null;

async function ensureTranscriber() {
  if (!transcriberPromise) {
    self.postMessage({ type: 'status', stage: 'loading-model' });
    transcriberPromise = pipeline(
      'automatic-speech-recognition',
      '/vendor/whisper/models/Xenova/whisper-base',
      { dtype: 'q8', device: 'wasm' }
    ).then((pipe) => {
      self.postMessage({ type: 'ready' });
      return pipe;
    }).catch((err) => {
      const msg = String(err && err.stack ? err.stack : (err && err.message ? err.message : err));
      self.postMessage({ type: 'init-error', error: msg });
      throw err;
    });
  }
  return transcriberPromise;
}

ensureTranscriber().catch(() => {});

self.onmessage = async (ev) => {
  const msg = ev.data || {};
  if (msg.type === 'warmup') {
    ensureTranscriber().catch(() => {});
    return;
  }
  if (msg.type !== 'transcribe' || !msg.audio16k) return;

  const t0 = performance.now();
  try {
    let sumSq = 0;
    for (let i = 0; i < msg.audio16k.length; i++) sumSq += msg.audio16k[i] * msg.audio16k[i];
    const rms = Math.sqrt(sumSq / Math.max(1, msg.audio16k.length));
    if (rms < 0.004) {
      self.postMessage({ type: 'result', id: msg.id, text: '', latencyMs: 1 });
      return;
    }

    const transcriber = await ensureTranscriber();
    const out = await transcriber(msg.audio16k, {
      chunk_length_s: 15,
      return_timestamps: false,
      task: 'transcribe'
    });
    const text = (out && out.text ? out.text : '').replace(/\[.*?\]|\(.*?\)/g, '').trim();
    self.postMessage({
      type: 'result',
      id: msg.id,
      text,
      latencyMs: Math.round(performance.now() - t0)
    });
  } catch (err) {
    self.postMessage({
      type: 'result',
      id: msg.id,
      text: '',
      error: String(err && err.message ? err.message : err)
    });
  }
};
