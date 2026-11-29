import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";

export function BrandMark({ size = 30 }: { size?: number }) {
  return <img src="/brand/apni-boli-mark.svg" alt="" width={size} height={size} className="fx-mark" />;
}

export function Wordmark() {
  return (
    <span className="fx-wordmark">
      <BrandMark />
      <span>apni<b>boli</b></span>
    </span>
  );
}

export function Spotlight({ className = "", children, as = "div", ...rest }: { className?: string; children: ReactNode; as?: "div" | "section" } & Record<string, unknown>) {
  const ref = useRef<HTMLElement>(null);
  function move(event: PointerEvent<HTMLElement>) {
    const el = ref.current;
    if (!el) return;
    const box = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${event.clientX - box.left}px`);
    el.style.setProperty("--my", `${event.clientY - box.top}px`);
  }
  const Tag = as as "div";
  return (
    <Tag ref={ref as never} className={`fx-spot ${className}`} onPointerMove={move} {...rest}>
      {children}
    </Tag>
  );
}

export function Ticker({ value }: { value: number | string }) {
  const [shown, setShown] = useState(typeof value === "number" ? 0 : value);
  useEffect(() => {
    if (typeof value !== "number") {
      setShown(value);
      return;
    }
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(value);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 900);
      setShown(Math.round(value * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{shown}</>;
}

export function VoiceOrb() {
  return (
    <div className="fx-orb" aria-hidden="true">
      <span className="fx-orb-ring" />
      <span className="fx-orb-ring" style={{ animationDelay: "1.2s" } as CSSProperties} />
      <span className="fx-orb-core">
        {[0, 1, 2, 3, 4, 5, 6].map((i) => <i key={i} style={{ animationDelay: `${i * 0.11}s` } as CSSProperties} />)}
      </span>
    </div>
  );
}

export function Marquee({ items }: { items: string[] }) {
  const row = items.map((item) => <span key={item}>{item}</span>);
  return (
    <div className="fx-marquee" aria-hidden="true">
      <div>{row}{row}</div>
    </div>
  );
}

export function Pipeline({ steps }: { steps: { label: string; detail: string }[] }) {
  return (
    <ol className="fx-pipeline">
      {steps.map((step, i) => (
        <li key={step.label} style={{ "--i": i } as CSSProperties}>
          <span className="fx-node">{i + 1}</span>
          <strong>{step.label}</strong>
          <small>{step.detail}</small>
        </li>
      ))}
    </ol>
  );
}
