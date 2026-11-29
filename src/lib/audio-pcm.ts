export interface PcmAudioData {
  readonly sampleRate: number;
  readonly channels: readonly Float32Array[];
}

export interface MediaOutputSupport {
  readonly supported: boolean;
  readonly label: string;
}

function finitePositive(value: number, name: string): number {
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${name} 必须是正数。`);
  return value;
}

function validatePcm(
  audio: PcmAudioData,
  options: { requireNonEmpty?: boolean } = {},
): { frameCount: number; channelCount: number } {
  finitePositive(audio.sampleRate, "采样率");
  if (!audio.channels.length) throw new Error("PCM 数据至少需要一个声道。");
  const frameCount = audio.channels[0].length;
  if (options.requireNonEmpty && !frameCount) throw new Error("音频没有采样数据。");
  if (!audio.channels.every((channel) => channel.length === frameCount)) {
    throw new Error("所有声道必须拥有相同的采样数。");
  }
  return { frameCount, channelCount: audio.channels.length };
}

function readAscii(view: DataView, offset: number, length: number): string {
  let value = "";
  for (let index = 0; index < length; index += 1) value += String.fromCharCode(view.getUint8(offset + index));
  return value;
}

function writeAscii(view: DataView, offset: number, value: string): void {
  for (let index = 0; index < value.length; index += 1) view.setUint8(offset + index, value.charCodeAt(index));
}

export function audioDurationSeconds(audio: PcmAudioData): number {
  const { frameCount } = validatePcm(audio, { requireNonEmpty: true });
  return frameCount / audio.sampleRate;
}

/** Parse a little-endian RIFF/WAVE file containing PCM or IEEE float samples. */
export function parseWav(input: ArrayBuffer | Uint8Array): PcmAudioData {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.byteLength < 12) throw new Error("WAV 文件头不完整。");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (readAscii(view, 0, 4) !== "RIFF" || readAscii(view, 8, 4) !== "WAVE") throw new Error("只支持 RIFF/WAVE 文件。");

  let format: number | undefined;
  let channels: number | undefined;
  let sampleRate: number | undefined;
  let bitsPerSample: number | undefined;
  let dataOffset = -1;
  let dataLength = 0;
  let offset = 12;
  while (offset + 8 <= view.byteLength) {
    const chunkId = readAscii(view, offset, 4);
    const chunkLength = view.getUint32(offset + 4, true);
    const chunkStart = offset + 8;
    if (chunkStart + chunkLength > view.byteLength) throw new Error("WAV 数据块超出文件范围。");
    if (chunkId === "fmt ") {
      if (chunkLength < 16) throw new Error("WAV fmt 数据块不完整。");
      format = view.getUint16(chunkStart, true);
      channels = view.getUint16(chunkStart + 2, true);
      sampleRate = view.getUint32(chunkStart + 4, true);
      bitsPerSample = view.getUint16(chunkStart + 14, true);
    } else if (chunkId === "data") {
      dataOffset = chunkStart;
      dataLength = chunkLength;
      break;
    }
    offset = chunkStart + chunkLength + (chunkLength % 2);
  }

  if (format === undefined || channels === undefined || sampleRate === undefined || bitsPerSample === undefined || dataOffset < 0) {
    throw new Error("WAV 缺少 fmt 或 data 数据块。");
  }
  if (format !== 1 && format !== 3) throw new Error("只支持 PCM 或 IEEE 浮点 WAV；压缩 WAV 不受支持。");
  if (channels < 1 || sampleRate < 1) throw new Error("WAV 的声道数或采样率无效。");
  if (![8, 16, 24, 32].includes(bitsPerSample)) throw new Error("当前只支持 8/16/24/32 位 WAV。");
  if (format === 3 && bitsPerSample !== 32) throw new Error("浮点 WAV 必须是 32 位。");
  const bytesPerSample = bitsPerSample / 8;
  const frameSize = channels * bytesPerSample;
  const frameCount = Math.floor(dataLength / frameSize);
  const output = Array.from({ length: channels }, () => new Float32Array(frameCount));

  for (let frame = 0; frame < frameCount; frame += 1) {
    for (let channel = 0; channel < channels; channel += 1) {
      const sampleOffset = dataOffset + frame * frameSize + channel * bytesPerSample;
      let sample: number;
      if (format === 3) sample = view.getFloat32(sampleOffset, true);
      else if (bitsPerSample === 8) sample = (view.getUint8(sampleOffset) - 128) / 128;
      else if (bitsPerSample === 16) sample = view.getInt16(sampleOffset, true) / 32768;
      else if (bitsPerSample === 24) {
        const raw = view.getUint8(sampleOffset) | (view.getUint8(sampleOffset + 1) << 8) | (view.getUint8(sampleOffset + 2) << 16);
        sample = (raw & 0x800000 ? raw - 0x1000000 : raw) / 8388608;
      } else sample = view.getInt32(sampleOffset, true) / 2147483648;
      output[channel][frame] = Number.isFinite(sample) ? Math.max(-1, Math.min(1, sample)) : 0;
    }
  }
  return { sampleRate, channels: output };
}

/** Encode normalized PCM samples as a browser-friendly 16-bit little-endian WAV. */
export function encodeWav(audio: PcmAudioData): Uint8Array {
  const { frameCount, channelCount } = validatePcm(audio);
  if (channelCount > 32) throw new Error("声道数量超出 WAV 导出范围。");
  const sampleRate = Math.round(audio.sampleRate);
  const dataLength = frameCount * channelCount * 2;
  const output = new Uint8Array(44 + dataLength);
  const view = new DataView(output.buffer);
  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataLength, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channelCount, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channelCount * 2, true);
  view.setUint16(32, channelCount * 2, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, "data");
  view.setUint32(40, dataLength, true);
  let offset = 44;
  for (let frame = 0; frame < frameCount; frame += 1) {
    for (const channel of audio.channels) {
      const raw = channel[frame];
      const clamped = Math.max(-1, Math.min(1, Number.isFinite(raw) ? raw : 0));
      const encoded = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
      view.setInt16(offset, encoded, true);
      offset += 2;
    }
  }
  return output;
}

export function processPcmAudio(
  audio: PcmAudioData,
  options: { startSeconds?: number; endSeconds?: number; gainDb?: number; fadeInSeconds?: number; fadeOutSeconds?: number } = {},
): PcmAudioData {
  const { frameCount } = validatePcm(audio, { requireNonEmpty: true });
  const startSeconds = Math.max(0, options.startSeconds ?? 0);
  const endSeconds = options.endSeconds === undefined ? frameCount / audio.sampleRate : options.endSeconds;
  if (!Number.isFinite(startSeconds) || !Number.isFinite(endSeconds) || endSeconds <= startSeconds) {
    throw new Error("音频裁切区间无效。");
  }
  const startIndex = Math.min(frameCount - 1, Math.floor(startSeconds * audio.sampleRate));
  const endIndex = Math.min(frameCount, Math.ceil(endSeconds * audio.sampleRate));
  if (endIndex <= startIndex) throw new Error("音频裁切区间没有采样数据。");
  const sliced = audio.channels.map((channel) => channel.slice(startIndex, endIndex));
  const gainDb = options.gainDb ?? 0;
  if (!Number.isFinite(gainDb)) throw new Error("音量必须是有效数字。");
  const gain = 10 ** (gainDb / 20);
  const length = sliced[0].length;
  const fadeInSamples = Math.min(length, Math.max(0, Math.round((options.fadeInSeconds ?? 0) * audio.sampleRate)));
  const fadeOutSamples = Math.min(length, Math.max(0, Math.round((options.fadeOutSeconds ?? 0) * audio.sampleRate)));
  const channels = sliced.map((channel) => {
    const output = new Float32Array(length);
    for (let index = 0; index < length; index += 1) {
      let multiplier = gain;
      if (fadeInSamples > 1 && index < fadeInSamples) multiplier *= index / (fadeInSamples - 1);
      if (fadeOutSamples > 1 && index >= length - fadeOutSamples) multiplier *= (length - 1 - index) / (fadeOutSamples - 1);
      const sample = channel[index] * multiplier;
      const bounded = Math.max(-1, Math.min(1, Number.isFinite(sample) ? sample : 0));
      output[index] = Object.is(bounded, -0) ? 0 : bounded;
    }
    return output;
  });
  return { sampleRate: audio.sampleRate, channels };
}

export function splitPcmAudio(audio: PcmAudioData, startSeconds: number, endSeconds: number): PcmAudioData {
  const { frameCount } = validatePcm(audio);
  const start = Math.max(0, Math.min(frameCount, Math.floor((Number.isFinite(startSeconds) ? startSeconds : 0) * audio.sampleRate)));
  const end = Math.max(start, Math.min(frameCount, Math.ceil((Number.isFinite(endSeconds) ? endSeconds : frameCount / audio.sampleRate) * audio.sampleRate)));
  return { sampleRate: audio.sampleRate, channels: audio.channels.map((channel) => channel.slice(start, end)) };
}

export function mergePcmAudio(clips: readonly PcmAudioData[]): PcmAudioData {
  if (!clips.length) throw new Error("至少选择一个音频片段。");
  const sampleRate = clips[0].sampleRate;
  clips.forEach((clip) => {
    validatePcm(clip);
    if (clip.sampleRate !== sampleRate) throw new Error("合并音频必须使用相同采样率。");
  });
  const channelCount = Math.max(...clips.map((clip) => clip.channels.length));
  const totalFrames = clips.reduce((total, clip) => total + clip.channels[0].length, 0);
  const output = Array.from({ length: channelCount }, () => new Float32Array(totalFrames));
  let cursor = 0;
  clips.forEach((clip) => {
    const length = clip.channels[0].length;
    clip.channels.forEach((channel, index) => output[index].set(channel, cursor));
    cursor += length;
  });
  return { sampleRate, channels: output };
}

/** Resample playback speed; this intentionally changes pitch and is labelled as such in the UI. */
export function tempoPcmAudio(audio: PcmAudioData, factor: number): PcmAudioData {
  const { frameCount } = validatePcm(audio);
  finitePositive(factor, "速度");
  if (frameCount === 0) {
    return { sampleRate: audio.sampleRate, channels: audio.channels.map(() => new Float32Array(0)) };
  }
  const outputLength = Math.max(1, Math.round(frameCount / factor));
  const channels = audio.channels.map((channel) => {
    const output = new Float32Array(outputLength);
    for (let index = 0; index < outputLength; index += 1) {
      const sourcePosition = Math.min(frameCount - 1, index * factor);
      const left = Math.floor(sourcePosition);
      const right = Math.min(frameCount - 1, left + 1);
      const weight = sourcePosition - left;
      output[index] = channel[left] * (1 - weight) + channel[right] * weight;
    }
    return output;
  });
  return { sampleRate: audio.sampleRate, channels };
}

const MEDIA_LABELS: Readonly<Record<string, string>> = {
  "audio/webm": "WebM",
  "video/webm": "WebM",
  "audio/wav": "WAV",
  "audio/mpeg": "MP3",
  "audio/aac": "AAC",
  "video/mp4": "MP4",
};

export function getMediaOutputSupport(mimeType: string, supportedMimeTypes: readonly string[]): MediaOutputSupport {
  const normalized = mimeType.toLocaleLowerCase().split(";")[0].trim();
  return {
    supported: supportedMimeTypes.some((type) => type.toLocaleLowerCase().split(";")[0].trim() === normalized),
    label: MEDIA_LABELS[normalized] ?? normalized,
  };
}
