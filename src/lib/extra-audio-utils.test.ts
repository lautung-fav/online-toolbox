import { describe, expect, it } from "vitest";
import {
  encodeWav,
  getMediaOutputSupport,
  mergePcmAudio,
  parseWav,
  splitPcmAudio,
  tempoPcmAudio,
  type AudioPcmData,
} from "./extra-audio-utils";

function fixtureAudio(): AudioPcmData {
  return {
    sampleRate: 4,
    channels: [new Float32Array([0, 0.5, -0.5, 1]), new Float32Array([1, 0, -1, 0.25])],
  };
}

describe("extra audio pure functions", () => {
  it("round-trips interleaved PCM through a 16-bit WAV container", () => {
    const parsed = parseWav(encodeWav(fixtureAudio()));

    expect(parsed.sampleRate).toBe(4);
    expect(parsed.channels).toHaveLength(2);
    expect(Array.from(parsed.channels[0])).toEqual([0, 0.5, -0.5, 0.999969482421875]);
    expect(Array.from(parsed.channels[1])).toEqual([0.999969482421875, 0, -1, 0.25]);
  });

  it("splits a PCM clip by seconds and clamps the requested range", () => {
    const result = splitPcmAudio(fixtureAudio(), 0.25, 0.75);

    expect(result.sampleRate).toBe(4);
    expect(Array.from(result.channels[0])).toEqual([0.5, -0.5]);
    expect(Array.from(splitPcmAudio(fixtureAudio(), -2, 20).channels[1])).toEqual([1, 0, -1, 0.25]);
  });

  it("merges clips by padding missing channels and silence", () => {
    const second: AudioPcmData = { sampleRate: 4, channels: [new Float32Array([0.25, 0.5])] };
    const result = mergePcmAudio([fixtureAudio(), second]);

    expect(result.channels).toHaveLength(2);
    expect(Array.from(result.channels[0])).toEqual([0, 0.5, -0.5, 1, 0.25, 0.5]);
    expect(Array.from(result.channels[1])).toEqual([1, 0, -1, 0.25, 0, 0]);
  });

  it("changes tempo by resampling without pretending to preserve pitch", () => {
    const result = tempoPcmAudio(fixtureAudio(), 2);

    expect(result.sampleRate).toBe(4);
    expect(result.channels[0]).toHaveLength(2);
    expect(Array.from(result.channels[0])).toEqual([0, -0.5]);
  });

  it("only advertises browser-native WebM media output", () => {
    expect(getMediaOutputSupport("audio/webm", ["audio/webm", "video/webm"])).toEqual({ supported: true, label: "WebM" });
    expect(getMediaOutputSupport("audio/mpeg", ["audio/webm"])).toEqual({ supported: false, label: "MP3" });
    expect(getMediaOutputSupport("video/mp4", ["video/webm"])).toEqual({ supported: false, label: "MP4" });
  });
});
