"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowCounterClockwise, DownloadSimple, Pause, Play, Shuffle } from "@phosphor-icons/react";
import {
  audioDurationSeconds,
  encodeWav,
  processPcmAudio,
  type PcmAudioData,
} from "@/lib/audio-pcm";
import {
  HANZI_PINYIN_SCOPE,
  MEMORY_THEME_ITEMS,
  WORLD_CLOCK_ZONES,
  type MemoryCard,
  type MemoryTheme,
  type PomodoroPhase,
  type SubtitleFormat,
  calculateTypingMetrics,
  chooseRandomOption,
  clampSeconds,
  convertSubtitles,
  createAsciiTable,
  createMemoryDeck,
  drawRandomOptions,
  formatDuration,
  formatWorldClock,
  generatePassword,
  hanziToPinyin,
  nextPomodoroPhase,
  parseChoiceOptions,
  searchAsciiTable,
} from "@/lib/expanded-media-chinese-utils";
import { CopyButton, FilePicker, ToolError, ToolLabel, ToolSuccess, downloadBlob } from "./shared";

const TOOL_TITLES: Readonly<Record<string, string>> = {
  "subtitle-convert": "字幕格式转换",
  "audio-trim": "音频剪辑",
  "audio-volume": "音量调整",
  "audio-fade": "音频淡入淡出",
  "world-clock": "世界时钟",
  "typing-speed": "打字测速",
  "memory-match": "翻卡配对",
  draw: "随机抽签",
  "decision-wheel": "做个决定",
  timer: "计时器",
  pomodoro: "番茄钟",
  password: "密码生成",
  "ascii-table": "ASCII 码表",
  "hanzi-pinyin": "汉字转拼音",
};

function secureRandom(): number {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi?.getRandomValues) {
    const values = new Uint32Array(1);
    cryptoApi.getRandomValues(values);
    return values[0] / 4_294_967_296;
  }
  return Math.random();
}

function currentTimestamp(): number {
  return Date.now();
}

function downloadText(text: string, filename: string, mimeType = "text/plain;charset=utf-8"): void {
  downloadBlob(new Blob([text], { type: mimeType }), filename);
}

function ToolIntro({ children }: { children: React.ReactNode }) {
  return <p className="tool-note" style={{ marginTop: 0 }}>{children}</p>;
}

function EmptyState({ children }: { children: React.ReactNode }) {
  return <div className="result-box muted">{children}</div>;
}

export function ExpandedMediaChineseTools({ toolId }: { toolId: string }) {
  switch (toolId) {
    case "subtitle-convert":
      return <SubtitleConvert />;
    case "audio-trim":
    case "audio-volume":
    case "audio-fade":
      return <AudioTool toolId={toolId} />;
    case "world-clock":
      return <WorldClock />;
    case "typing-speed":
      return <TypingSpeed />;
    case "memory-match":
      return <MemoryMatch />;
    case "draw":
      return <RandomDraw />;
    case "decision-wheel":
      return <DecisionWheel />;
    case "timer":
      return <TimerTool />;
    case "pomodoro":
      return <Pomodoro />;
    case "password":
      return <PasswordGenerator />;
    case "ascii-table":
      return <AsciiTable />;
    case "hanzi-pinyin":
      return <HanziPinyin />;
    default:
      return <div className="tool-panel"><strong>{TOOL_TITLES[toolId] ?? toolId}</strong><ToolIntro>这个模块暂未登记该 toolId；不会伪造处理结果。</ToolIntro></div>;
  }
}

function inferSubtitleFormat(name: string): SubtitleFormat {
  const extension = name.toLocaleLowerCase().split(".").pop();
  return extension === "vtt" ? "vtt" : extension === "lrc" ? "lrc" : "srt";
}

function SubtitleConvert() {
  const [input, setInput] = useState("1\n00:00:01,000 --> 00:00:03,000\n欢迎使用在线工具箱。\n\n2\n00:00:04,000 --> 00:00:06,000\n字幕只在浏览器内转换。 ");
  const [from, setFrom] = useState<SubtitleFormat>("srt");
  const [to, setTo] = useState<SubtitleFormat>("vtt");
  const [offset, setOffset] = useState("0");
  const [result, setResult] = useState("");
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");

  const convert = () => {
    try {
      const value = convertSubtitles(input, from, to, Number(offset) || 0);
      if (!value) throw new Error("没有识别到字幕条目，请检查格式和时间轴。");
      setResult(value);
      setError("");
    } catch (cause) {
      setResult("");
      setError(cause instanceof Error ? cause.message : "字幕转换失败，请检查输入。 ");
    }
  };

  const loadFile = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    try {
      setInput(await file.text());
      setFileName(file.name);
      setFrom(inferSubtitleFormat(file.name));
      setError("");
      setResult("");
    } catch {
      setError("无法读取字幕文件；文件仍只在当前浏览器内处理。 ");
    }
  };

  return <div className="tool-workspace-grid">
    <div className="tool-panel">
      <ToolIntro>SRT、VTT、LRC 的基础时间轴和文本互转。时间偏移以毫秒计算，负数会把时间轴向前移动并钳制到 0。</ToolIntro>
      <FilePicker accept=".srt,.vtt,.lrc,text/plain" label="选择本地字幕文件" onChange={loadFile} />
      {fileName && <ToolSuccess>已读取 {fileName}，没有上传。</ToolSuccess>}
      <ToolLabel htmlFor="subtitle-input">字幕内容</ToolLabel>
      <textarea className="tool-textarea" id="subtitle-input" onChange={(event) => setInput(event.target.value)} value={input} />
      <div className="field-grid" style={{ marginTop: 12 }}>
        <div><ToolLabel htmlFor="subtitle-from">输入格式</ToolLabel><select className="tool-select" id="subtitle-from" onChange={(event) => setFrom(event.target.value as SubtitleFormat)} value={from}><option value="srt">SRT</option><option value="vtt">VTT</option><option value="lrc">LRC</option></select></div>
        <div><ToolLabel htmlFor="subtitle-to">输出格式</ToolLabel><select className="tool-select" id="subtitle-to" onChange={(event) => setTo(event.target.value as SubtitleFormat)} value={to}><option value="srt">SRT</option><option value="vtt">VTT</option><option value="lrc">LRC</option></select></div>
      </div>
      <div style={{ marginTop: 12 }}><ToolLabel htmlFor="subtitle-offset">整体偏移（毫秒）</ToolLabel><input className="tool-input" id="subtitle-offset" onChange={(event) => setOffset(event.target.value)} type="number" value={offset} /></div>
      <div className="tool-actions"><button className="primary-button" onClick={convert} type="button">转换字幕</button></div>
      {error && <ToolError>{error}</ToolError>}
    </div>
    <div className="tool-panel">
      <ToolLabel>转换结果</ToolLabel>
      {result ? <pre className="result-box">{result}</pre> : <EmptyState>点击“转换字幕”后显示结果。</EmptyState>}
      <div className="tool-actions"><CopyButton text={result} /><button className="secondary-button" disabled={!result} onClick={() => result && downloadText(result, `converted.${to}`, to === "vtt" ? "text/vtt;charset=utf-8" : "text/plain;charset=utf-8")} type="button"><DownloadSimple size={16} /> 下载 {to.toUpperCase()}</button></div>
      <ToolIntro>仅覆盖基础时间轴与文本；ASS 样式、复杂定位、编码自动修复和外部字幕库不在浏览器原生范围内。</ToolIntro>
    </div>
  </div>;
}

type AudioToolId = "audio-trim" | "audio-volume" | "audio-fade";

function createAudioContext(): AudioContext {
  const contextConstructor = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!contextConstructor) throw new Error("当前浏览器不支持 Web Audio 解码。");
  return new contextConstructor();
}

async function decodeLocalAudio(file: File): Promise<PcmAudioData> {
  const context = createAudioContext();
  try {
    const decoded = await context.decodeAudioData(await file.arrayBuffer());
    return { sampleRate: decoded.sampleRate, channels: Array.from({ length: decoded.numberOfChannels }, (_, index) => decoded.getChannelData(index).slice()) };
  } finally {
    await context.close().catch(() => undefined);
  }
}

function AudioTool({ toolId }: { toolId: AudioToolId }) {
  const [audio, setAudio] = useState<PcmAudioData | null>(null);
  const [fileName, setFileName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [startSeconds, setStartSeconds] = useState(0);
  const [endSeconds, setEndSeconds] = useState(0);
  const [gainDb, setGainDb] = useState(0);
  const [fadeInSeconds, setFadeInSeconds] = useState(0);
  const [fadeOutSeconds, setFadeOutSeconds] = useState(0);
  const previewUrlRef = useRef("");
  const duration = audio ? audioDurationSeconds(audio) : 0;

  useEffect(() => () => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
  }, []);

  const clearPreview = () => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = "";
    setPreviewUrl("");
  };

  const load = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setLoading(true);
    setError("");
    clearPreview();
    setResult(null);
    try {
      const decoded = await decodeLocalAudio(file);
      const nextDuration = audioDurationSeconds(decoded);
      setAudio(decoded);
      setFileName(file.name);
      setStartSeconds(0);
      setEndSeconds(nextDuration);
    } catch (cause) {
      setAudio(null);
      setFileName("");
      setError(cause instanceof Error ? `${cause.message} 浏览器支持的音频格式取决于系统解码器。` : "音频无法解码，请换一个本地文件。 ");
    } finally {
      setLoading(false);
    }
  };

  const exportWav = () => {
    if (!audio) {
      setError("请先选择本地音频文件。");
      return;
    }
    try {
      const processed = processPcmAudio(audio, {
        startSeconds: toolId === "audio-trim" ? startSeconds : 0,
        endSeconds: toolId === "audio-trim" ? endSeconds : duration,
        gainDb: toolId === "audio-volume" ? gainDb : 0,
        fadeInSeconds: toolId === "audio-fade" ? fadeInSeconds : 0,
        fadeOutSeconds: toolId === "audio-fade" ? fadeOutSeconds : 0,
      });
      const wav = encodeWav(processed);
      const blob = new Blob([wav.buffer as ArrayBuffer], { type: "audio/wav" });
      clearPreview();
      const url = URL.createObjectURL(blob);
      previewUrlRef.current = url;
      setPreviewUrl(url);
      setResult(blob);
      setError("");
    } catch (cause) {
      setResult(null);
      setError(cause instanceof Error ? cause.message : "音频处理失败，请检查参数。 ");
    }
  };

  const title = toolId === "audio-trim" ? "音频剪辑" : toolId === "audio-volume" ? "音量调整" : "音频淡入淡出";
  return <div className="tool-workspace-grid">
    <div className="tool-panel">
      <ToolIntro>文件在当前浏览器内通过 Web Audio 解码，处理后只导出 WAV。浏览器原生没有 MP3、AAC、M4A 或 FLAC 编码器，因此不会伪装提供这些输出格式。</ToolIntro>
      <FilePicker accept="audio/*" label="选择本地音频文件" onChange={load} />
      {fileName && <div className="file-info"><strong>{fileName}</strong><span>{duration.toFixed(2)} 秒 · {audio?.channels.length ?? 0} 声道</span></div>}
      {toolId === "audio-trim" && <div className="field-grid" style={{ marginTop: 14 }}><div><ToolLabel htmlFor="audio-start">开始（秒）</ToolLabel><input className="tool-input" id="audio-start" max={duration} min={0} onChange={(event) => setStartSeconds(Number(event.target.value))} step="0.01" type="number" value={startSeconds} /></div><div><ToolLabel htmlFor="audio-end">结束（秒）</ToolLabel><input className="tool-input" id="audio-end" max={duration} min={0} onChange={(event) => setEndSeconds(Number(event.target.value))} step="0.01" type="number" value={endSeconds} /></div></div>}
      {toolId === "audio-volume" && <div style={{ marginTop: 14 }}><ToolLabel htmlFor="audio-gain">增益（dB）<span>{gainDb} dB</span></ToolLabel><input id="audio-gain" max={24} min={-24} onChange={(event) => setGainDb(Number(event.target.value))} step="0.5" type="range" value={gainDb} style={{ width: "100%" }} /></div>}
      {toolId === "audio-fade" && <div className="field-grid" style={{ marginTop: 14 }}><div><ToolLabel htmlFor="audio-fade-in">淡入（秒）</ToolLabel><input className="tool-input" id="audio-fade-in" max={duration} min={0} onChange={(event) => setFadeInSeconds(Number(event.target.value))} step="0.1" type="number" value={fadeInSeconds} /></div><div><ToolLabel htmlFor="audio-fade-out">淡出（秒）</ToolLabel><input className="tool-input" id="audio-fade-out" max={duration} min={0} onChange={(event) => setFadeOutSeconds(Number(event.target.value))} step="0.1" type="number" value={fadeOutSeconds} /></div></div>}
      <div className="tool-actions"><button className="primary-button" disabled={loading || !audio} onClick={exportWav} type="button">{loading ? "解码中…" : `处理并导出 ${title}`}</button></div>
      {error && <ToolError>{error}</ToolError>}
    </div>
    <div className="tool-panel">
      <ToolLabel>WAV 结果预览</ToolLabel>
      {previewUrl ? <audio controls src={previewUrl} style={{ width: "100%" }}>当前浏览器不支持音频预览。</audio> : <EmptyState>处理后的 WAV 会在这里提供本地预览。</EmptyState>}
      <div className="tool-actions"><button className="secondary-button" disabled={!result} onClick={() => result && downloadBlob(result, `${fileName.replace(/\.[^.]+$/u, "") || "audio"}.wav`)} type="button"><DownloadSimple size={16} /> 下载 WAV</button></div>
    </div>
  </div>;
}

function WorldClock() {
  const [now, setNow] = useState(0);
  const [visibleZones, setVisibleZones] = useState(WORLD_CLOCK_ZONES.map((zone) => zone.id));
  useEffect(() => {
    const refresh = () => setNow(currentTimestamp());
    const initial = window.setTimeout(refresh, 0);
    const interval = window.setInterval(refresh, 1000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
    };
  }, []);
  return <div className="tool-panel">
    <ToolIntro>使用浏览器内置的 IANA 时区数据实时刷新；不会请求网络。勾选需要对照的城市即可规划跨时区会议。</ToolIntro>
    <div className="field-grid">{WORLD_CLOCK_ZONES.map((zone) => <label key={zone.id} style={{ display: "flex", alignItems: "center", gap: 7, color: "var(--text-soft)", fontSize: 12 }}><input checked={visibleZones.includes(zone.id)} onChange={(event) => setVisibleZones((current) => event.target.checked ? [...current, zone.id] : current.filter((id) => id !== zone.id))} type="checkbox" />{zone.label}</label>)}</div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10, marginTop: 16 }}>{WORLD_CLOCK_ZONES.filter((zone) => visibleZones.includes(zone.id)).map((zone) => { const reading = formatWorldClock(now, zone.timeZone); return <div className="result-box" key={zone.id} style={{ minHeight: 0 }}><strong>{zone.label}</strong><div style={{ fontSize: 24, marginTop: 7 }}>{reading.time}</div><div>{reading.date}</div><small>{reading.zone}</small></div>; })}</div>
  </div>;
}

function TimerTool() {
  const [inputSeconds, setInputSeconds] = useState(300);
  const [remaining, setRemaining] = useState(300_000);
  const [running, setRunning] = useState(false);
  const [completed, setCompleted] = useState(false);
  const deadline = useRef<number | null>(null);

  useEffect(() => {
    if (!running) return undefined;
    const tick = () => {
      const next = Math.max(0, (deadline.current ?? currentTimestamp()) - currentTimestamp());
      setRemaining(next);
      if (next === 0) {
        setRunning(false);
        setCompleted(true);
      }
    };
    tick();
    const interval = window.setInterval(tick, 100);
    return () => window.clearInterval(interval);
  }, [running]);

  const reset = () => {
    const seconds = clampSeconds(inputSeconds);
    setRunning(false);
    setCompleted(false);
    setRemaining(seconds * 1000);
  };
  const start = () => {
    if (remaining <= 0) reset();
    deadline.current = currentTimestamp() + Math.max(1000, remaining);
    setCompleted(false);
    setRunning(true);
  };
  return <div className="tool-panel" style={{ textAlign: "center" }}>
    <ToolIntro>倒计时在本地页面运行。切换标签页时浏览器可能降低刷新频率，但恢复后会按真实时间校正。</ToolIntro>
    <div className="result-box" aria-live="polite" style={{ fontSize: "clamp(42px, 10vw, 80px)", fontWeight: 700, minHeight: 0, paddingBlock: 28 }}>{formatDuration(remaining)}</div>
    <div style={{ maxWidth: 260, margin: "16px auto 0" }}><ToolLabel htmlFor="timer-seconds">时长（秒）</ToolLabel><input className="tool-input" disabled={running} id="timer-seconds" min={1} onChange={(event) => { const next = clampSeconds(Number(event.target.value)); setInputSeconds(next); if (!running) setRemaining(next * 1000); }} type="number" value={inputSeconds} /></div>
    <div className="tool-actions" style={{ justifyContent: "center" }}><button className="primary-button" onClick={running ? () => setRunning(false) : start} type="button">{running ? <><Pause size={16} /> 暂停</> : <><Play size={16} /> 开始</>}</button><button className="secondary-button" onClick={reset} type="button"><ArrowCounterClockwise size={16} /> 重置</button></div>
    {completed && <ToolSuccess>倒计时结束。</ToolSuccess>}
  </div>;
}

function PasswordGenerator() {
  const [length, setLength] = useState(20);
  const [options, setOptions] = useState({ lowercase: true, uppercase: true, numbers: true, symbols: true, excludeAmbiguous: true });
  const [password, setPassword] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [error, setError] = useState("");
  const generate = () => {
    try {
      const next = generatePassword({ length, ...options }, secureRandom);
      setPassword(next);
      setHistory((current) => [next, ...current].slice(0, 5));
      setError("");
    } catch (cause) {
      setPassword("");
      setError(cause instanceof Error ? cause.message : "密码生成失败。 ");
    }
  };
  const toggle = (key: keyof typeof options) => setOptions((current) => ({ ...current, [key]: !current[key] }));
  return <div className="tool-workspace-grid">
    <div className="tool-panel"><ToolIntro>使用浏览器随机数生成密码；密码不会保存到服务器。历史只保存在当前页面内，刷新后清空。</ToolIntro><ToolLabel htmlFor="password-length">长度：{length}</ToolLabel><input id="password-length" max={128} min={4} onChange={(event) => setLength(clampSeconds(Number(event.target.value), 4, 128))} type="range" value={length} style={{ width: "100%" }} /><div style={{ display: "grid", gap: 9, marginTop: 14 }}>{(["lowercase", "uppercase", "numbers", "symbols", "excludeAmbiguous"] as const).map((key) => <label key={key} style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, color: "var(--text-soft)" }}><input checked={options[key]} onChange={() => toggle(key)} type="checkbox" />{key === "lowercase" ? "小写字母" : key === "uppercase" ? "大写字母" : key === "numbers" ? "数字" : key === "symbols" ? "符号" : "排除易混淆字符（Il1O0o）"}</label>)}</div><div className="tool-actions"><button className="primary-button" onClick={generate} type="button"><Shuffle size={16} /> 生成密码</button></div>{error && <ToolError>{error}</ToolError>}</div>
    <div className="tool-panel"><ToolLabel>生成结果</ToolLabel><input className="tool-input" readOnly type="text" value={password} placeholder="点击生成密码" /><div className="tool-actions"><CopyButton text={password} /></div><ToolLabel>当前页面历史</ToolLabel>{history.length ? <div className="match-list">{history.map((item, index) => <code className="match-item" key={`${item}-${index}`}>{item}</code>)}</div> : <EmptyState>还没有生成记录。</EmptyState>}</div>
  </div>;
}

const TYPING_SAMPLES = [
  "春风拂过窗台，阳光落在桌面上。请在浏览器内完成这段练习，原始文字不会离开当前页面。",
  "把复杂的问题拆成清晰的小步骤，保持专注，持续练习，就能看见稳定而真实的进步。",
  "在线工具箱优先使用浏览器原生能力，处理文本和文件时保留本地隐私边界。",
] as const;

function TypingSpeed() {
  const [sampleIndex, setSampleIndex] = useState(0);
  const [input, setInput] = useState("");
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [bestCpm, setBestCpm] = useState(0);
  const reference = TYPING_SAMPLES[sampleIndex];
  const metrics = calculateTypingMetrics(reference, input, elapsedMs);

  useEffect(() => {
    if (!running || startedAt === null) return undefined;
    const interval = window.setInterval(() => setElapsedMs(currentTimestamp() - startedAt), 100);
    return () => window.clearInterval(interval);
  }, [running, startedAt]);

  const start = () => {
    setStartedAt(Date.now() - elapsedMs);
    setRunning(true);
    setFinished(false);
  };
  const reset = (nextSample = sampleIndex) => {
    setSampleIndex(nextSample);
    setInput("");
    setRunning(false);
    setFinished(false);
    setElapsedMs(0);
    setStartedAt(null);
  };
  const handleInput = (value: string) => {
    setInput(value);
    if (!running || startedAt === null) return;
    const nextMetrics = calculateTypingMetrics(reference, value, Date.now() - startedAt);
    if (nextMetrics.typedCharacters >= Array.from(reference).length) {
      const nextElapsed = Date.now() - startedAt;
      setElapsedMs(nextElapsed);
      setRunning(false);
      setFinished(true);
      setBestCpm((current) => Math.max(current, calculateTypingMetrics(reference, value, nextElapsed).charactersPerMinute));
    }
  };
  return <div className="tool-workspace-grid">
    <div className="tool-panel"><ToolIntro>开始后在输入框中打字，统计正确字符/分钟与正确率。计时和文本都只保留在当前页面。</ToolIntro><ToolLabel>练习文本</ToolLabel><div className="result-box" style={{ minHeight: 0 }}>{reference}</div><div className="tool-actions"><button className="secondary-button" onClick={() => reset((sampleIndex + 1) % TYPING_SAMPLES.length)} type="button"><Shuffle size={16} /> 换一段</button><button className="secondary-button" onClick={() => reset()} type="button"><ArrowCounterClockwise size={16} /> 重置</button></div></div>
    <div className="tool-panel"><ToolLabel htmlFor="typing-input">你的输入</ToolLabel><textarea className="tool-textarea" disabled={!running} id="typing-input" onChange={(event) => handleInput(event.target.value)} placeholder={running ? "开始输入…" : "点击开始后输入"} value={input} /><div className="tool-actions"><button className="primary-button" onClick={running ? () => { setElapsedMs(startedAt === null ? elapsedMs : Date.now() - startedAt); setRunning(false); } : start} type="button">{running ? <><Pause size={16} /> 暂停</> : <><Play size={16} /> {finished ? "再次开始" : "开始测试"}</>}</button></div><div className="stats-grid"><div className="stat-box"><strong>{metrics.charactersPerMinute.toFixed(0)}</strong><span>字/分钟</span></div><div className="stat-box"><strong>{metrics.accuracy.toFixed(1)}%</strong><span>正确率</span></div><div className="stat-box"><strong>{metrics.correctCharacters}</strong><span>正确字</span></div><div className="stat-box"><strong>{metrics.incorrectCharacters}</strong><span>错误字</span></div><div className="stat-box"><strong>{formatDuration(elapsedMs)}</strong><span>用时</span></div></div>{bestCpm > 0 && <p>本页最佳：{bestCpm.toFixed(0)} 字/分钟</p>}</div>
  </div>;
}

const MEMORY_PAIR_OPTIONS = [6, 8, 10, 18] as const;

function MemoryMatch() {
  const [theme, setTheme] = useState<MemoryTheme>("emoji");
  const [pairCount, setPairCount] = useState<number>(6);
  const [deck, setDeck] = useState<MemoryCard[]>(() => createMemoryDeck("emoji", 6, secureRandom));
  const [flipped, setFlipped] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [moves, setMoves] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const mismatchTimer = useRef<number | null>(null);
  const finished = deck.length > 0 && deck.every((card) => card.matched);
  const elapsed = elapsedMs;
  const matchedPairs = deck.filter((card) => card.matched).length / 2;
  const columns = pairCount === 6 ? 3 : pairCount === 8 ? 4 : pairCount === 10 ? 5 : 6;

  useEffect(() => {
    if (startedAt === null || finished) return undefined;
    const interval = window.setInterval(() => setElapsedMs(Date.now() - startedAt), 100);
    return () => window.clearInterval(interval);
  }, [finished, startedAt]);

  useEffect(() => () => {
    if (mismatchTimer.current !== null) window.clearTimeout(mismatchTimer.current);
  }, []);

  const reset = (nextTheme = theme, nextPairCount = pairCount) => {
    if (mismatchTimer.current !== null) window.clearTimeout(mismatchTimer.current);
    setTheme(nextTheme);
    setPairCount(nextPairCount);
    setDeck(createMemoryDeck(nextTheme, nextPairCount, secureRandom));
    setFlipped([]);
    setBusy(false);
    setMoves(0);
    setStartedAt(null);
    setElapsedMs(0);
  };

  const flip = (card: MemoryCard) => {
    if (busy || card.matched || flipped.includes(card.id) || finished) return;
    if (startedAt === null) setStartedAt(currentTimestamp());
    if (flipped.length === 0) {
      setFlipped([card.id]);
      return;
    }
    const first = deck.find((item) => item.id === flipped[0]);
    if (!first) return;
    setMoves((current) => current + 1);
    setFlipped([first.id, card.id]);
    if (first.pairId === card.pairId) {
      setDeck((current) => current.map((item) => item.pairId === card.pairId ? { ...item, matched: true } : item));
      setFlipped([]);
      return;
    }
    setBusy(true);
    mismatchTimer.current = window.setTimeout(() => {
      setFlipped([]);
      setBusy(false);
      mismatchTimer.current = null;
    }, 650);
  };

  return <div className="tool-panel"><ToolIntro>翻开两张卡片寻找相同图案，步数和计时在本地记录。没有网络，也不会保存卡片内容。</ToolIntro><div className="field-grid"><div><ToolLabel htmlFor="memory-theme">主题</ToolLabel><select className="tool-select" id="memory-theme" onChange={(event) => reset(event.target.value as MemoryTheme, pairCount)} value={theme}>{Object.keys(MEMORY_THEME_ITEMS).map((key) => <option key={key} value={key}>{key === "emoji" ? "Emoji" : key === "flags" ? "国旗" : key === "animals" ? "动物" : key === "fruits" ? "水果" : key === "numbers" ? "数字" : "汉字"}</option>)}</select></div><div><ToolLabel htmlFor="memory-size">牌面</ToolLabel><select className="tool-select" id="memory-size" onChange={(event) => reset(theme, Number(event.target.value))} value={pairCount}>{MEMORY_PAIR_OPTIONS.map((value) => <option key={value} value={value}>{value === 18 ? "6 × 6" : value === 10 ? "4 × 5" : value === 8 ? "4 × 4" : "3 × 4"}</option>)}</select></div></div><div className="tool-actions"><button className="secondary-button" onClick={() => reset()} type="button"><ArrowCounterClockwise size={16} /> 重新开局</button><span style={{ alignSelf: "center", color: "var(--text-muted)", fontSize: 12 }}>步数 {moves} · 时间 {formatDuration(elapsed)} · 配对 {matchedPairs}/{pairCount}</span></div><div style={{ display: "grid", gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gap: 8, marginTop: 16 }}>{deck.map((card) => <MemoryCardButton card={card} flipped={flipped.includes(card.id)} key={card.id} onClick={() => flip(card)} />)}</div>{finished && <ToolSuccess>全部配对完成！共 {moves} 步，用时 {formatDuration(elapsed)}。</ToolSuccess>}</div>;
}

function MemoryCardButton({ card, flipped, onClick }: { card: MemoryCard; flipped: boolean; onClick: () => void }) {
  const visible = flipped || card.matched;
  return <button aria-label={visible ? `卡片 ${card.value}` : "未翻开的卡片"} className="secondary-button" onClick={onClick} type="button" style={{ minHeight: 58, padding: 5, fontSize: visible ? 24 : 18, background: card.matched ? "var(--blue-soft)" : undefined }}>{visible ? card.value : "?"}</button>;
}

function RandomDraw() {
  const [input, setInput] = useState("今天吃什么\n看电影\n散步\n读书");
  const [count, setCount] = useState(1);
  const [result, setResult] = useState<string[]>([]);
  const [history, setHistory] = useState<string[][]>([]);
  const [error, setError] = useState("");
  const draw = () => {
    try {
      const options = parseChoiceOptions(input);
      const next = drawRandomOptions(options, count, secureRandom);
      setResult(next);
      setHistory((current) => [next, ...current].slice(0, 8));
      setError("");
    } catch (cause) {
      setResult([]);
      setError(cause instanceof Error ? cause.message : "抽签失败，请先输入选项。 ");
    }
  };
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolIntro>每行一个选项，也支持逗号分隔。多签会在本次抽取中去重；“重新抽签”会产生新的本地随机结果。</ToolIntro><ToolLabel htmlFor="draw-options">候选项</ToolLabel><textarea className="tool-textarea" id="draw-options" onChange={(event) => setInput(event.target.value)} value={input} /><div style={{ marginTop: 12 }}><ToolLabel htmlFor="draw-count">抽取数量</ToolLabel><input className="tool-input" id="draw-count" min={1} onChange={(event) => setCount(Math.max(1, Number(event.target.value) || 1))} type="number" value={count} /></div><div className="tool-actions"><button className="primary-button" onClick={draw} type="button"><Shuffle size={16} /> 抽签</button></div>{error && <ToolError>{error}</ToolError>}</div><div className="tool-panel"><ToolLabel>本次结果</ToolLabel>{result.length ? <div className="match-list">{result.map((value, index) => <div className="match-item" key={`${value}-${index}`} style={{ fontSize: 18 }}>{value}</div>)}</div> : <EmptyState>点击“抽签”开始。</EmptyState>}<ToolLabel>历史记录</ToolLabel>{history.length ? <div className="match-list">{history.map((items, index) => <div className="match-item" key={`${items.join("|")}-${index}`}>{items.join("、")}</div>)}</div> : <p>历史只存在当前页面。</p>}</div></div>;
}

function drawWheel(canvas: HTMLCanvasElement, options: readonly string[]) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const size = 320;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = size * ratio;
  canvas.height = size * ratio;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, size, size);
  const center = size / 2;
  const radius = 140;
  const segment = (Math.PI * 2) / Math.max(1, options.length);
  const colors = ["#1768ee", "#7c3aed", "#0f9d75", "#e05a33", "#d97706", "#d946ef", "#0891b2", "#475569"];
  context.save();
  context.translate(center, center);
  options.forEach((option, index) => {
    const start = -Math.PI / 2 + index * segment;
    context.beginPath();
    context.moveTo(0, 0);
    context.arc(0, 0, radius, start, start + segment);
    context.closePath();
    context.fillStyle = colors[index % colors.length];
    context.fill();
    context.strokeStyle = "rgba(255,255,255,.9)";
    context.lineWidth = 2;
    context.stroke();
    context.save();
    context.rotate(start + segment / 2 + Math.PI / 2);
    context.fillStyle = "#fff";
    context.font = "600 13px system-ui, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(option.length > 10 ? `${option.slice(0, 10)}…` : option, 0, -radius + 24);
    context.restore();
  });
  context.beginPath();
  context.arc(0, 0, 25, 0, Math.PI * 2);
  context.fillStyle = "#fff";
  context.fill();
  context.strokeStyle = "rgba(15, 23, 42, .18)";
  context.stroke();
  context.restore();
}

function DecisionWheel() {
  const [input, setInput] = useState("喝咖啡\n喝茶\n散步\n看电影");
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [error, setError] = useState("");
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const timer = useRef<number | null>(null);
  const options = useMemo(() => parseChoiceOptions(input), [input]);

  useEffect(() => {
    if (canvas.current) drawWheel(canvas.current, options);
  }, [options]);
  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
  }, []);

  const spin = () => {
    if (options.length < 2) {
      setError("请至少输入两个选项。");
      return;
    }
    const selected = chooseRandomOption(options, secureRandom);
    const selectedIndex = options.indexOf(selected);
    const segment = 360 / options.length;
    const targetModulo = 360 - (selectedIndex * segment + segment / 2);
    const currentModulo = ((rotation % 360) + 360) % 360;
    const delta = (targetModulo - currentModulo + 360) % 360;
    setRotation(rotation + 360 * 5 + delta);
    setSpinning(true);
    setError("");
    timer.current = window.setTimeout(() => {
      setResult(selected);
      setHistory((current) => [selected, ...current].slice(0, 8));
      setSpinning(false);
      timer.current = null;
    }, 3100);
  };

  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolIntro>转盘动画和随机选择都在浏览器内完成。输入一行一个选项，修改选项后再点击转动。</ToolIntro><ToolLabel htmlFor="wheel-options">转盘选项</ToolLabel><textarea className="tool-textarea" id="wheel-options" onChange={(event) => setInput(event.target.value)} value={input} /><div className="tool-actions"><button className="primary-button" disabled={spinning} onClick={spin} type="button"><Shuffle size={16} /> {spinning ? "转动中…" : "转动转盘"}</button></div>{error && <ToolError>{error}</ToolError>}<p>当前 {options.length} 个选项；结果不会发送到网络。</p></div><div className="tool-panel" style={{ textAlign: "center" }}><div style={{ position: "relative", width: "min(320px, 100%)", margin: "0 auto" }}><div style={{ position: "absolute", zIndex: 2, top: -7, left: "calc(50% - 10px)", width: 0, height: 0, borderLeft: "10px solid transparent", borderRight: "10px solid transparent", borderTop: "22px solid #0f172a" }} /><canvas ref={canvas} width={320} height={320} style={{ display: "block", width: "100%", height: "auto", borderRadius: "50%", transform: `rotate(${rotation}deg)`, transition: spinning ? "transform 3s cubic-bezier(.12,.75,.18,1)" : "none", boxShadow: "0 10px 24px rgba(15,23,42,.12)" }} /></div><div className="result-box" aria-live="polite" style={{ minHeight: 0, marginTop: 14, fontSize: 20 }}>{result || "等待转盘结果"}</div><ToolLabel>历史记录</ToolLabel>{history.length ? <div className="match-list">{history.map((value, index) => <div className="match-item" key={`${value}-${index}`}>{value}</div>)}</div> : <p>历史只存在当前页面。</p>}</div></div>;
}

const POMODORO_LABELS: Readonly<Record<PomodoroPhase, string>> = { focus: "专注", short: "短休息", long: "长休息" };

function Pomodoro() {
  const [durations, setDurations] = useState({ focus: 25 * 60, short: 5 * 60, long: 15 * 60 });
  const [phase, setPhase] = useState<PomodoroPhase>("focus");
  const [remaining, setRemaining] = useState(25 * 60 * 1000);
  const [running, setRunning] = useState(false);
  const [completedFocus, setCompletedFocus] = useState(0);
  const [completed, setCompleted] = useState(false);
  const deadline = useRef<number | null>(null);

  useEffect(() => {
    if (!running) return undefined;
    const tick = () => {
      const next = Math.max(0, (deadline.current ?? currentTimestamp()) - currentTimestamp());
      setRemaining(next);
      if (next === 0) {
        setRunning(false);
        setCompleted(true);
      }
    };
    tick();
    const interval = window.setInterval(tick, 100);
    return () => window.clearInterval(interval);
  }, [running]);

  const reset = () => {
    setRunning(false);
    setCompleted(false);
    setRemaining(durations[phase] * 1000);
  };
  const selectPhase = (next: PomodoroPhase) => {
    setPhase(next);
    setRunning(false);
    setCompleted(false);
    setRemaining(durations[next] * 1000);
  };
  const nextPhase = () => {
    const next = nextPomodoroPhase(phase, completedFocus);
    if (phase === "focus") setCompletedFocus((current) => current + 1);
    selectPhase(next);
  };
  const start = () => {
    if (remaining <= 0) setRemaining(durations[phase] * 1000);
    deadline.current = currentTimestamp() + Math.max(1000, remaining);
    setCompleted(false);
    setRunning(true);
  };
  const updateDuration = (key: PomodoroPhase, value: number) => {
    const next = clampSeconds(value, 1, 120 * 60);
    setDurations((current) => ({ ...current, [key]: next }));
    if (!running && phase === key) setRemaining(next * 1000);
  };
  return <div className="tool-panel" style={{ textAlign: "center" }}><ToolIntro>专注、短休息、长休息在当前页面倒计时；阶段不会上传。完成专注后可手动进入下一阶段，避免在后台偷偷播放声音。</ToolIntro><div className="tool-actions" style={{ justifyContent: "center" }}>{(Object.keys(POMODORO_LABELS) as PomodoroPhase[]).map((key) => <button className={key === phase ? "primary-button" : "secondary-button"} key={key} onClick={() => selectPhase(key)} type="button">{POMODORO_LABELS[key]}</button>)}</div><div className="result-box" aria-live="polite" style={{ fontSize: "clamp(42px, 10vw, 80px)", fontWeight: 700, minHeight: 0, paddingBlock: 28 }}>{formatDuration(remaining)}</div><div className="field-grid" style={{ marginTop: 14, textAlign: "left" }}>{(Object.keys(POMODORO_LABELS) as PomodoroPhase[]).map((key) => <div key={key}><ToolLabel htmlFor={`pomodoro-${key}`}>{POMODORO_LABELS[key]}（分钟）</ToolLabel><input className="tool-input" disabled={running} id={`pomodoro-${key}`} max={120} min={1} onChange={(event) => updateDuration(key, Number(event.target.value))} type="number" value={Math.round(durations[key] / 60)} /></div>)}</div><div className="tool-actions" style={{ justifyContent: "center" }}><button className="primary-button" onClick={running ? () => setRunning(false) : start} type="button">{running ? <><Pause size={16} /> 暂停</> : <><Play size={16} /> 开始</>}</button><button className="secondary-button" onClick={reset} type="button"><ArrowCounterClockwise size={16} /> 重置</button><button className="secondary-button" onClick={nextPhase} type="button">下一阶段</button></div>{completed && <ToolSuccess>{POMODORO_LABELS[phase]}结束；点击“下一阶段”继续。</ToolSuccess>}<p>已完成专注 {completedFocus} 次。</p></div>;
}

function AsciiTable() {
  const [query, setQuery] = useState("");
  const [extended, setExtended] = useState(false);
  const entries = useMemo(() => searchAsciiTable(query, extended), [extended, query]);
  const total = createAsciiTable(extended).length;
  return <div className="tool-panel"><ToolIntro>提供 0–127 ASCII；勾选扩展后显示浏览器按 Latin-1 解释的 128–255 字节。可按十进制、十六进制、字符、控制名或转义序列查询。</ToolIntro><div className="field-grid"><div><ToolLabel htmlFor="ascii-query">查询</ToolLabel><input className="tool-input" id="ascii-query" onChange={(event) => setQuery(event.target.value)} placeholder="例如 65、41、LF、A" value={query} /></div><label style={{ display: "flex", alignItems: "center", gap: 7, alignSelf: "end", minHeight: 40, color: "var(--text-soft)", fontSize: 12 }}><input checked={extended} onChange={(event) => setExtended(event.target.checked)} type="checkbox" />显示扩展 128–255</label></div><p>当前显示 {entries.length} / {total} 项。</p><div style={{ maxHeight: 430, overflow: "auto", marginTop: 12, background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 8 }}><table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}><thead><tr><th style={{ padding: 9, textAlign: "left" }}>DEC</th><th style={{ padding: 9, textAlign: "left" }}>HEX</th><th style={{ padding: 9, textAlign: "left" }}>OCT</th><th style={{ padding: 9, textAlign: "left" }}>BIN</th><th style={{ padding: 9, textAlign: "left" }}>字符/控制名</th><th style={{ padding: 9, textAlign: "left" }}>转义</th></tr></thead><tbody>{entries.map((entry) => <tr key={entry.code}><td style={{ padding: 8, borderTop: "1px solid var(--line)" }}>{entry.code}</td><td style={{ padding: 8, borderTop: "1px solid var(--line)" }}>{entry.hex}</td><td style={{ padding: 8, borderTop: "1px solid var(--line)" }}>{entry.octal}</td><td style={{ padding: 8, borderTop: "1px solid var(--line)", fontFamily: "ui-monospace, monospace" }}>{entry.binary}</td><td style={{ padding: 8, borderTop: "1px solid var(--line)" }}>{entry.display}</td><td style={{ padding: 8, borderTop: "1px solid var(--line)", fontFamily: "ui-monospace, monospace" }}>{entry.escape}</td></tr>)}</tbody></table>{!entries.length && <EmptyState>没有匹配的 ASCII 项。</EmptyState>}</div></div>;
}

function HanziPinyin() {
  const [input, setInput] = useState("你好，中国北京。欢迎使用在线工具箱。");
  const [format, setFormat] = useState<"tone" | "number" | "initial">("tone");
  const result = useMemo(() => hanziToPinyin(input, format), [format, input]);
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolIntro>{HANZI_PINYIN_SCOPE}</ToolIntro><ToolLabel htmlFor="hanzi-input">汉字文本</ToolLabel><textarea className="tool-textarea" id="hanzi-input" onChange={(event) => setInput(event.target.value)} value={input} /><div style={{ marginTop: 12 }}><ToolLabel htmlFor="pinyin-format">输出格式</ToolLabel><select className="tool-select" id="pinyin-format" onChange={(event) => setFormat(event.target.value as "tone" | "number" | "initial")} value={format}><option value="tone">带声调：nǐ hǎo</option><option value="number">数字声调：ni3 hao3</option><option value="initial">首字母：n h</option></select></div></div><div className="tool-panel"><ToolLabel>转换结果</ToolLabel><pre className="result-box">{result.output || "输入汉字后显示结果。"}</pre><div className="tool-actions"><CopyButton text={result.output} /></div>{result.unsupported.length ? <ToolError>未收录字符：{result.unsupported.join("、")}。它们已原样保留；本工具不会联网补充大型词库。</ToolError> : <ToolSuccess>当前文本中的汉字均在内置字表范围内，或不是汉字。</ToolSuccess>}</div></div>;
}
