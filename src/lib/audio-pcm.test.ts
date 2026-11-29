import { describe, expect, it } from "vitest";
import {
  audioDurationSeconds,
  encodeWav,
  getMediaOutputSupport,
  mergePcmAudio,
  parseWav,
  processPcmAudio,
  splitPcmAudio,
  tempoPcmAudio,
  type PcmAudioData,
} from "./audio-pcm";

function fixtureAudio(): PcmAudioData {
  return {
    sampleRate: 4,
    channels: [new Float32Array([0, 0.5, -0.5, 1]), new Float32Array([1, 0, -1, 0.25])],
  };
}

describe("audio-pcm", () => {
  it("round-trips interleaved PCM through a 16-bit WAV container with sanitization", () => {
    const wav = encodeWav(fixtureAudio());
    expect(new TextDecoder().decode(wav.slice(0, 4))).toBe("RIFF");
    expect(new TextDecoder().decode(wav.slice(8, 12))).toBe("WAVE");
    expect(new DataView(wav.buffer).getUint16(22, true)).toBe(2);
    expect(new DataView(wav.buffer).getUint32(40, true)).toBe(16);

    const parsed = parseWav(wav);
    expect(parsed.sampleRate).toBe(4);
    expect(parsed.channels).toHaveLength(2);
    expect(Array.from(parsed.channels[0])).toEqual([0, 0.5, -0.5, 0.999969482421875]);
    expect(Array.from(parsed.channels[1])).toEqual([0.999969482421875, 0, -1, 0.25]);

    const sanitized = parseWav(
      encodeWav({
        sampleRate: 44100.4,
        channels: [new Float32Array([Number.NaN, 2, -2])],
      }),
    );
    expect(sanitized.sampleRate).toBe(44100);
    expect(Array.from(sanitized.channels[0])).toEqual([0, 0.999969482421875, -1]);

    expect(() =>
      encodeWav({
        sampleRate: 44100,
        channels: Array.from({ length: 33 }, () => new Float32Array([0])),
      }),
    ).toThrow(/声道数量/u);
  });

  it("processes PCM trim, gain, and fade-in/out while rejecting invalid trim ranges", () => {
    const source: PcmAudioData = { sampleRate: 4, channels: [new Float32Array([0.25, -0.5, 0.75, -1])] };
    expect(audioDurationSeconds(source)).toBe(1);

    const trimmed = processPcmAudio(source, { startSeconds: 0.25, endSeconds: 0.75 });
    expect(Array.from(trimmed.channels[0])).toEqual([-0.5, 0.75]);

    const faded = processPcmAudio(source, { fadeInSeconds: 0.5, fadeOutSeconds: 0.5 });
    expect(faded.channels[0][0]).toBe(0);
    expect(faded.channels[0][3]).toBe(0);

    expect(() => processPcmAudio(source, { startSeconds: 0.8, endSeconds: 0.2 })).toThrow(/裁切区间/u);
  });

  it("splits a PCM clip by seconds and clamps the requested range", () => {
    const result = splitPcmAudio(fixtureAudio(), 0.25, 0.75);
    expect(result.sampleRate).toBe(4);
    expect(Array.from(result.channels[0])).toEqual([0.5, -0.5]);
    expect(Array.from(splitPcmAudio(fixtureAudio(), -2, 20).channels[1])).toEqual([1, 0, -1, 0.25]);
  });

  it("merges clips by padding missing channels and rejects mismatched sample rates", () => {
    const second: PcmAudioData = { sampleRate: 4, channels: [new Float32Array([0.25, 0.5])] };
    const result = mergePcmAudio([fixtureAudio(), second]);

    expect(result.channels).toHaveLength(2);
    expect(Array.from(result.channels[0])).toEqual([0, 0.5, -0.5, 1, 0.25, 0.5]);
    expect(Array.from(result.channels[1])).toEqual([1, 0, -1, 0.25, 0, 0]);

    expect(() =>
      mergePcmAudio([fixtureAudio(), { sampleRate: 8, channels: [new Float32Array([0])] }]),
    ).toThrow(/相同采样率/u);
  });

  it("changes tempo by resampling without pretending to preserve pitch", () => {
    const result = tempoPcmAudio(fixtureAudio(), 2);
    expect(result.sampleRate).toBe(4);
    expect(result.channels[0]).toHaveLength(2);
    expect(Array.from(result.channels[0])).toEqual([0, -0.5]);
  });

  it("only advertises browser-native WebM media output", () => {
    expect(getMediaOutputSupport("audio/webm", ["audio/webm", "video/webm"])).toEqual({
      supported: true,
      label: "WebM",
    });
    expect(getMediaOutputSupport("audio/mpeg", ["audio/webm"])).toEqual({
      supported: false,
      label: "MP3",
    });
    expect(getMediaOutputSupport("video/mp4", ["video/webm"])).toEqual({
      supported: false,
      label: "MP4",
    });
  });
});
