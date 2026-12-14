import MP4Box from 'mp4box';
import { clipLength, response, type Clip } from './assets';

const worker = self as unknown as DedicatedWorkerGlobalScope;
const queue: Clip[] = [];
const urlsByClip = new Map<Clip, string[]>();
const pending = new Set<Clip>();
let decoding = false;

async function fetchClip(clip: Clip) {
  for (const url of urlsByClip.get(clip) ?? []) {
    try { return await (await response(url, 7000)).arrayBuffer(); } catch { /* Try the supplied original. */ }
  }
  throw new Error('Film source unavailable');
}

async function decode(clip: Clip) {
  const buffer = await fetchClip(clip) as ArrayBuffer & { fileStart: number };
  buffer.fileStart = 0;
  const file = MP4Box.createFile();
  let config: VideoDecoderConfig | undefined;
  let error: unknown;
  const samples: Parameters<typeof file.onSamples>[2] = [];
  file.onReady = ({ videoTracks }) => {
    const track = videoTracks[0];
    if (!track?.video) return;
    const avc = file.getTrackById(track.id).mdia.minf.stbl.stsd.entries.find((entry) => entry.avcC)?.avcC;
    if (!avc) return;
    const bytes = new MP4Box.DataStream(undefined, 0, MP4Box.DataStream.BIG_ENDIAN);
    avc.write(bytes);
    config = { codec: track.codec, codedWidth: track.video.width, codedHeight: track.video.height, description: bytes.buffer.slice(8, bytes.position) };
    file.setExtractionOptions(track.id, undefined, { nbSamples: 12 });
    file.start();
  };
  file.onSamples = (_id, _user, batch) => samples.push(...batch);
  file.onError = (failure) => { error = failure; };
  file.appendBuffer(buffer);
  file.flush();
  if (error || !config || !samples.length) throw new Error('Unable to demux H.264 stream');
  if (!(await VideoDecoder.isConfigSupported(config)).supported) throw new Error('H.264 decoding unavailable');
  const origin = Math.min(...samples.map((sample) => sample.cts * 1e6 / sample.timescale));
  const canvas = new OffscreenCanvas(1600, 900);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Offscreen canvas unavailable');
  const encoding = new Set<Promise<void>>();
  const decoder = new VideoDecoder({
    error: (failure) => { error = failure; },
    output(frame) {
      const index = Math.round((frame.timestamp - origin) / 40000);
      if (index >= 0 && index < clipLength[clip]) {
        context.drawImage(frame, 0, 0, 1600, 900);
        const task = canvas.convertToBlob({ type: 'image/jpeg', quality: .9 }).then((blob) => {
          worker.postMessage({ clip, index, blob });
        }).catch((failure) => { error = failure; });
        encoding.add(task);
        void task.then(() => encoding.delete(task));
      }
      frame.close();
    },
  });
  try {
    decoder.configure(config);
    for (const sample of samples) {
      if (error || decoder.state !== 'configured') break;
      while (decoder.decodeQueueSize > 8 && !error) await new Promise((resolve) => setTimeout(resolve, 10));
      if (error || decoder.state !== 'configured') break;
      decoder.decode(new EncodedVideoChunk({
        type: sample.is_sync ? 'key' : 'delta',
        timestamp: Math.round(sample.cts * 1e6 / sample.timescale),
        duration: Math.round(sample.duration * 1e6 / sample.timescale),
        data: sample.data,
      }));
    }
    await decoder.flush();
    await Promise.all(encoding);
    if (error) throw error;
    worker.postMessage({ clip, complete: true });
  } finally {
    if (decoder.state !== 'closed') decoder.close();
  }
}

async function work() {
  if (decoding) return;
  decoding = true;
  try {
    while (queue.length) {
      const clip = queue.shift()!;
      try { await decode(clip); }
      catch { worker.postMessage({ clip, unavailable: true }); }
    }
  } finally { decoding = false; }
}

worker.onmessage = ({ data }: MessageEvent<{ clip: Clip; urls: string[] }>) => {
  const { clip, urls } = data;
  urlsByClip.set(clip, urls);
  if (pending.has(clip)) {
    const index = queue.indexOf(clip);
    if (index >= 0) queue.unshift(...queue.splice(index, 1));
    return;
  }
  pending.add(clip);
  queue.unshift(clip);
  void work();
};
