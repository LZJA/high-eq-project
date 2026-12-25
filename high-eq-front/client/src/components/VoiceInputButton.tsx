import { useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Loader2, X, Check } from "lucide-react";
import { assistantAPI } from "@/lib/api";
import { IconVoiceMic, IconVoiceWave } from "@/components/icons/BrandIcons";

export function appendVoiceText(
  prev: string,
  spoken: string,
  maxLength?: number,
  separator = "，",
) {
  const trimmedPrev = prev.trim();
  const next = trimmedPrev ? `${trimmedPrev}${separator}${spoken}` : spoken;
  return typeof maxLength === "number" ? next.slice(0, maxLength) : next;
}

const MAX_RECORD_SECONDS = 55;
const MIN_RECORD_MS = 600;

/**
 * 将浏览器录制的音频转码为标准 16kHz 16-bit 单声道 WAV，兼容所有 iOS/Android/桌面浏览器及后端 ASR
 */
async function encodeToWav16k(blob: Blob): Promise<File> {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      return fallbackFile(blob);
    }
    const ctx = new AudioCtx();
    try {
      const arrayBuffer = await blob.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
      const targetRate = 16000;
      const frameCount = Math.max(1, Math.ceil(decoded.duration * targetRate));
      const offline = new OfflineAudioContext(1, frameCount, targetRate);
      const source = offline.createBufferSource();
      source.buffer = decoded;
      source.connect(offline.destination);
      source.start(0);
      const rendered = await offline.startRendering();
      const pcm = rendered.getChannelData(0);
      const wavBuffer = buildWavBuffer(pcm, targetRate);
      return new File([wavBuffer], "voice.wav", { type: "audio/wav" });
    } finally {
      ctx.close().catch(() => {});
    }
  } catch {
    return fallbackFile(blob);
  }
}

function fallbackFile(blob: Blob): File {
  const mime = (blob.type || "audio/webm").split(";")[0];
  const ext = mime.includes("mp4") || mime.includes("m4a")
    ? "m4a"
    : mime.includes("ogg")
      ? "ogg"
      : mime.includes("wav")
        ? "wav"
        : "webm";
  return new File([blob], `voice.${ext}`, { type: mime });
}

function buildWavBuffer(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const dataLength = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataLength, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataLength, true);
  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }
  return buffer;
}

function pickSupportedMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  return candidates.find((t) => MediaRecorder.isTypeSupported(t));
}

interface VoiceInputButtonProps {
  onTranscript: (text: string) => void;
  disabled?: boolean;
  /** pill：带文字胶囊按钮；icon：精致圆角图标按钮（适合嵌入输入框旁） */
  variant?: "pill" | "icon";
  label?: string;
  className?: string;
}

export function VoiceInputButton({
  onTranscript,
  disabled = false,
  variant = "pill",
  label = "语音输入",
  className = "",
}: VoiceInputButtonProps) {
  const [status, setStatus] = useState<"idle" | "recording" | "transcribing">("idle");
  const [seconds, setSeconds] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef<number>(0);
  const cancelledRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  const cleanupStream = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    recorderRef.current = null;
  };

  useEffect(() => cleanupStream, []);

  const stopRecording = (cancel = false) => {
    cancelledRef.current = cancel;
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") {
      rec.stop();
    } else {
      cleanupStream();
      setStatus("idle");
      setSeconds(0);
    }
  };

  const startRecording = async () => {
    if (disabled || status !== "idle") return;
    if (!localStorage.getItem("access_token")) {
      toast.info("登录后即可使用语音转文字输入", {
        action: {
          label: "去登录",
          onClick: () => {
            window.location.href = "/login";
          },
        },
      });
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      toast.error("当前浏览器暂不支持麦克风录音，可使用系统键盘语音输入");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;
      chunksRef.current = [];
      cancelledRef.current = false;

      const mimeType = pickSupportedMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const elapsed = Date.now() - startedAtRef.current;
        const wasCancelled = cancelledRef.current;
        const mime = recorder.mimeType || mimeType || "audio/webm";
        const recordedChunks = [...chunksRef.current];
        chunksRef.current = [];
        cleanupStream();
        setSeconds(0);

        if (wasCancelled) {
          setStatus("idle");
          return;
        }
        if (elapsed < MIN_RECORD_MS || recordedChunks.length === 0) {
          setStatus("idle");
          toast.info("说话时间太短，再试一次吧");
          return;
        }

        setStatus("transcribing");
        try {
          const rawBlob = new Blob(recordedChunks, { type: mime });
          const audioFile = await encodeToWav16k(rawBlob);
          const text = await assistantAPI.transcribe(audioFile);
          if (text?.trim()) {
            onTranscript(text.trim());
            toast.success("语音已转为文字");
          } else {
            toast.info("没有听清内容，请再说一次");
          }
        } catch (err: any) {
          toast.error(err?.response?.data?.message || err?.message || "语音转文字失败，请重试");
        } finally {
          setStatus("idle");
        }
      };

      startedAtRef.current = Date.now();
      setSeconds(0);
      setStatus("recording");
      recorder.start(250);

      timerRef.current = window.setInterval(() => {
        const next = Math.floor((Date.now() - startedAtRef.current) / 1000);
        setSeconds(next);
        if (next >= MAX_RECORD_SECONDS) {
          stopRecording(false);
        }
      }, 300);
    } catch (err: any) {
      cleanupStream();
      setStatus("idle");
      if (err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError") {
        toast.error("麦克风权限未开启，请在浏览器设置中允许访问麦克风");
      } else {
        toast.error("无法启动麦克风，请检查设备权限");
      }
    }
  };

  const formattedTime = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(
    seconds % 60,
  ).padStart(2, "0")}`;

  if (status === "recording") {
    return (
      <div className={`inline-flex items-center gap-1 ${className}`}>
        <button
          type="button"
          onClick={() => stopRecording(false)}
          aria-label="完成录音并转成文字"
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-tone-coral-border bg-tone-coral-soft px-2.5 text-xs font-medium text-tone-coral shadow-xs ring-2 ring-[#D96B4F]/20 transition-all hover:bg-tone-coral-soft-hover dark:border-rose-500/40 dark:bg-rose-950/60 dark:text-rose-200"
        >
          <IconVoiceWave className="size-3.5 shrink-0 text-tone-coral" />
          <span className="tabular-nums">{formattedTime}</span>
          <span className="inline-flex items-center gap-0.5 rounded-full bg-[#D96B4F] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
            <Check className="size-2.5" />
            完成
          </span>
        </button>
        <button
          type="button"
          onClick={() => stopRecording(true)}
          aria-label="取消录音"
          title="取消录音"
          className="inline-flex size-7 items-center justify-center rounded-full border border-border/80 bg-card text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <X className="size-3.5" />
        </button>
      </div>
    );
  }

  if (status === "transcribing") {
    return (
      <span
        className={`inline-flex h-8 items-center gap-1.5 rounded-full border border-primary/25 bg-primary/[0.06] px-2.5 text-xs font-medium text-primary ${className}`}
      >
        <Loader2 className="size-3.5 animate-spin" />
        <span>识别中…</span>
      </span>
    );
  }

  if (variant === "icon") {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={startRecording}
        title={label}
        aria-label={label}
        className={`group inline-flex size-8 shrink-0 items-center justify-center rounded-xl border border-border/85 bg-card text-primary shadow-xs transition-all hover:border-primary/40 hover:bg-tone-indigo-soft/70 active:scale-95 disabled:pointer-events-none disabled:opacity-40 dark:hover:bg-primary/15 ${className}`}
      >
        <IconVoiceMic className="size-4.5 transition-transform group-hover:scale-105" />
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={startRecording}
      aria-label={label}
      className={`group inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-primary/25 bg-card px-2.5 text-xs font-medium text-primary shadow-xs transition-all hover:border-primary/45 hover:bg-tone-indigo-soft/75 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40 dark:hover:bg-primary/15 ${className}`}
    >
      <IconVoiceMic className="size-4 shrink-0 transition-transform group-hover:scale-105" />
      <span>{label}</span>
    </button>
  );
}

interface VoiceTextareaShellProps {
  children: ReactNode;
  onTranscript: (text: string) => void;
  disabled?: boolean;
  label?: string;
  className?: string;
}

/** 统一包裹多行输入框，在右下角固定挂载精致语音输入按钮 */
export function VoiceTextareaShell({
  children,
  onTranscript,
  disabled = false,
  label = "语音输入",
  className = "",
}: VoiceTextareaShellProps) {
  return (
    <div className={`relative ${className}`}>
      {children}
      <div className="absolute right-2.5 bottom-2.5 z-10 flex items-center">
        <VoiceInputButton
          variant="icon"
          label={label}
          disabled={disabled}
          onTranscript={onTranscript}
        />
      </div>
    </div>
  );
}
