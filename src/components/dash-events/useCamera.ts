"use client";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";

/** idle: not asked yet. Everything after "on" is a reason it can't work, and each gets its own words on screen. */
export type CameraState = "idle" | "starting" | "on" | "refused" | "none" | "busy" | "unsupported" | "stopped";

type Reader = (video: HTMLVideoElement) => Promise<string | null>;
type Detector = { detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]> };
type DetectorClass = { new (options: { formats: string[] }): Detector; getSupportedFormats(): Promise<string[]> };

/** The phone's own QR reader when it has one. Otherwise jsQR on a small copy of the picture, which is plenty for a code held up to a phone. */
async function makeReader(): Promise<Reader> {
  const Native = (window as Window & { BarcodeDetector?: DetectorClass }).BarcodeDetector;
  let own: Detector | null = null;
  try {
    if (Native && (await Native.getSupportedFormats()).includes("qr_code")) own = new Native({ formats: ["qr_code"] });
  } catch {}
  let slow: Reader | null = null;
  return async (video) => {
    if (own) {
      // Some phones say they can and then can't.
      try { return (await own.detect(video))[0]?.rawValue ?? null; } catch { own = null; }
    }
    return (slow ??= await makeSlowReader())(video);
  };
}
async function makeSlowReader(): Promise<Reader> {
  const { default: jsQR } = await import("jsqr");
  const canvas = document.createElement("canvas");
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  return async (video) => {
    const { videoWidth: w, videoHeight: h } = video;
    if (!pen || !w || !h) return null;
    const scale = Math.min(1, 560 / Math.min(w, h));
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    pen.drawImage(video, 0, 0, canvas.width, canvas.height);
    return jsQR(pen.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: "attemptBoth" })?.data || null;
  };
}

const why = (error: unknown): CameraState => {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "refused";
  if (["NotFoundError", "OverconstrainedError", "NotSupportedError"].includes(name)) return "none";
  return "busy";
};

/** Shows the back camera in the `video` it gives you and calls `onText` with every QR it sees, several times a second. */
export function useCamera(onText: (text: string) => void) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<CameraState>("idle");
  const [turn, setTurn] = useState(0);
  const saw = useEffectEvent(onText);
  const start = useCallback(() => {
    if (!navigator.mediaDevices?.getUserMedia) { setState("unsupported"); return; }
    setState("starting");
    setTurn((n) => n + 1);
  }, []);

  // Someone who said yes before doesn't need to press anything.
  useEffect(() => {
    let here = true;
    navigator.permissions?.query({ name: "camera" as PermissionName }).then((p) => { if (here && p.state === "granted") start(); }, () => {});
    return () => { here = false; };
  }, [start]);

  useEffect(() => {
    if (!turn) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stream: MediaStream | undefined;
    let lock: WakeLockSentinel | undefined;
    const stayAwake = () => navigator.wakeLock?.request("screen").then((l) => { if (live) lock = l; else void l.release(); }, () => {});
    // Locking the phone or switching apps can end the camera. Coming back should just work.
    const back = () => {
      if (document.visibilityState !== "visible") return;
      if (stream && stream.getVideoTracks()[0]?.readyState !== "live") { setTurn((n) => n + 1); return; }
      void video.current?.play().catch(() => {});
      void stayAwake();
    };
    document.addEventListener("visibilitychange", back);

    void (async () => {
      try {
        const got = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } });
        const el = video.current;
        if (!live || !el) { got.getTracks().forEach((t) => t.stop()); return; }
        stream = got;
        got.getVideoTracks()[0].addEventListener("ended", () => { if (live && document.visibilityState === "visible") setState("stopped"); });
        el.srcObject = got;
        await el.play();
        const read = await makeReader();
        if (!live) return;
        setState("on");
        void stayAwake();
        const look = async () => {
          if (!live) return;
          if (el.readyState >= 2 && document.visibilityState === "visible") {
            const text = await read(el).catch(() => null);
            if (live && text) saw(text);
          }
          if (live) timer = setTimeout(look, 140);
        };
        void look();
      } catch (error) {
        if (live) setState(why(error));
      }
    })();
    return () => {
      live = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", back);
      stream?.getTracks().forEach((t) => t.stop());
      void lock?.release().catch(() => {});
    };
  }, [turn]);

  return { video, state, start };
}
