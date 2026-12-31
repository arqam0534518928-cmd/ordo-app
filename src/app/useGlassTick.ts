import { useEffect, useRef } from "react";

export function useGlassTick(muted: boolean) {
  const audio = useRef<AudioContext | null>(null);
  useEffect(() => () => {
    const context = audio.current;
    audio.current = null;
    if (context) void context.close().catch(() => {});
  }, [muted]);

  return (press: boolean) => {
    if (muted || !window.AudioContext || (!press && !navigator.userActivation?.hasBeenActive)) return;
    try {
      const ctx = audio.current ??= new AudioContext();
      if (ctx.state === "suspended") {
        if (!press) return;
        void ctx.resume().catch(() => {});
      }
      const now = ctx.currentTime;
      const pitch = press ? 940 : 1190;
      const volume = press ? .036 : .018;
      for (const [frequency, level] of [[pitch, volume], [pitch * 2.67, volume * .13]]) {
        const tone = ctx.createOscillator();
        const gain = ctx.createGain();
        tone.frequency.setValueAtTime(frequency, now);
        tone.frequency.exponentialRampToValueAtTime(frequency * .96, now + .08);
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(level, now + .004);
        gain.gain.exponentialRampToValueAtTime(.00001, now + .11);
        tone.connect(gain).connect(ctx.destination);
        tone.onended = () => { tone.disconnect(); gain.disconnect(); };
        tone.start(now);
        tone.stop(now + .12);
      }
    } catch {
      // Navigation remains usable even if the browser disallows audio.
    }
  };
}
