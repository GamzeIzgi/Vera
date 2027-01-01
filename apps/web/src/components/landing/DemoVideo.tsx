"use client";

// The App Store preview video on the home page. Plays by itself without sound (not for
// visitors who asked for less motion); the button starts it again from the top with sound.
import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import s from "./landing.module.css";

export function DemoVideo() {
  const { t } = useT();
  const ref = useRef<HTMLVideoElement>(null);
  const [sound, setSound] = useState(false);

  useEffect(() => {
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      ref.current?.play().catch(() => {});
    }
  }, []);

  const toggle = () => {
    const v = ref.current;
    if (!v) return;
    if (sound) {
      v.pause();
      v.muted = true;
      setSound(false);
      return;
    }
    v.muted = false;
    v.currentTime = 0;
    v.play().catch(() => {});
    setSound(true);
  };

  return (
    <figure className={s.demo}>
      <video
        ref={ref}
        className={s.demoVideo}
        src="/demo/heyvera-demo.mp4"
        poster="/demo/demo-poster.jpg"
        width={720}
        height={1560}
        muted
        loop={!sound}
        playsInline
        preload="metadata"
        onEnded={() => {
          if (ref.current) ref.current.muted = true;
          setSound(false);
        }}
        aria-label={t("A 40-page PDF is opened in HeyVera and read aloud, with its pages on screen")}
      />
      <button type="button" onClick={toggle} className={s.demoButton}>
        {sound ? t("Stop") : t("Play with sound")}
      </button>
    </figure>
  );
}
