import React, { useRef, useCallback } from "react";

function hslToHex(h: number, s = 72, l = 52): string {
  const sn = s / 100;
  const ln = l / 100;
  const a = sn * Math.min(ln, 1 - ln);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = ln - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1)));
    return Math.round(255 * c)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

function hexToHue(hex: string): number {
  const h = hex.replace("#", "");
  if (h.length !== 6) return 0;
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 0;
  const d = max - min;
  let hue = 0;
  if (max === r) hue = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) hue = (b - r) / d + 2;
  else hue = (r - g) / d + 4;
  return hue * 60;
}

interface ColorWheelPickerProps {
  value: string | null;
  onChange: (hex: string | null) => void;
}

export function ColorWheelPicker({ value, onChange }: ColorWheelPickerProps) {
  const ringRef = useRef<HTMLDivElement>(null);
  const size = 136;
  const ringW = 22;
  const half = size / 2;
  const dotRadius = half - ringW / 2;

  const getHue = useCallback((e: React.MouseEvent | MouseEvent): number => {
    const ring = ringRef.current;
    if (!ring) return 0;
    const rect = ring.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    let angle = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    if (angle < 0) angle += 360;
    return angle % 360;
  }, []);

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      const hue = getHue(e);
      onChange(hslToHex(hue));
    },
    [getHue, onChange],
  );

  const currentHue = value ? hexToHue(value) : null;
  const dotAngleDeg = currentHue != null ? currentHue - 90 : null;
  const dotAngleRad =
    dotAngleDeg != null ? (dotAngleDeg * Math.PI) / 180 : null;
  const dotX =
    dotAngleRad != null ? half + dotRadius * Math.cos(dotAngleRad) : null;
  const dotY =
    dotAngleRad != null ? half + dotRadius * Math.sin(dotAngleRad) : null;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 10,
        padding: "10px 8px 8px",
      }}
    >
      {/* Hue ring */}
      <div
        style={{ position: "relative", width: size, height: size, cursor: "crosshair" }}
      >
        <div
          ref={ringRef}
          onClick={handleClick}
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "50%",
            background: `conic-gradient(
              hsl(0,72%,52%), hsl(20,72%,52%), hsl(40,72%,52%), hsl(60,72%,52%),
              hsl(80,72%,52%), hsl(100,72%,52%), hsl(120,72%,52%), hsl(140,72%,52%),
              hsl(160,72%,52%), hsl(180,72%,52%), hsl(200,72%,52%), hsl(220,72%,52%),
              hsl(240,72%,52%), hsl(260,72%,52%), hsl(280,72%,52%), hsl(300,72%,52%),
              hsl(320,72%,52%), hsl(340,72%,52%), hsl(360,72%,52%)
            )`,
          }}
        />
        {/* cutout */}
        <div
          style={{
            position: "absolute",
            inset: ringW,
            borderRadius: "50%",
            background: "var(--pd-glass-bg)",
            pointerEvents: "none",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexDirection: "column",
            gap: 3,
          }}
        >
          {value ? (
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: "50%",
                background: value,
                boxShadow:
                  "0 0 0 1.5px rgba(255,255,255,0.18), inset 0 0 0 1px rgba(0,0,0,0.3)",
                transition: "background 0.15s ease",
              }}
            />
          ) : (
            <span
              style={{
                fontSize: 8.5,
                color: "var(--pd-ink-faint)",
                fontFamily: "var(--pd-font-mono)",
                textAlign: "center",
                lineHeight: 1.3,
                letterSpacing: "0.07em",
                textTransform: "uppercase",
              }}
            >
              pick
              <br />
              hue
            </span>
          )}
        </div>
        {/* selected dot */}
        {dotX != null && dotY != null && (
          <div
            style={{
              position: "absolute",
              width: 11,
              height: 11,
              left: dotX - 5.5,
              top: dotY - 5.5,
              borderRadius: "50%",
              border: "2.5px solid #fff",
              background: value ?? "transparent",
              boxShadow: "0 1px 5px rgba(0,0,0,0.6)",
              pointerEvents: "none",
            }}
          />
        )}
      </div>

      {/* Selected color info */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 20 }}>
        {value ? (
          <>
            <span
              style={{
                fontFamily: "var(--pd-font-mono)",
                fontSize: 10,
                color: "var(--pd-ink-mute)",
                letterSpacing: "0.06em",
              }}
            >
              {value}
            </span>
            <button
              type="button"
              onClick={() => onChange(null)}
              style={{
                fontFamily: "var(--pd-font-mono)",
                fontSize: 9,
                color: "var(--pd-ink-faint)",
                background: "transparent",
                border: "none",
                cursor: "pointer",
                padding: 0,
                letterSpacing: "0.04em",
                textDecoration: "underline",
              }}
            >
              clear
            </button>
          </>
        ) : (
          <span
            style={{
              fontFamily: "var(--pd-font-mono)",
              fontSize: 9,
              color: "var(--pd-ink-faint)",
              letterSpacing: "0.06em",
            }}
          >
            click ring to filter by hue
          </span>
        )}
      </div>
    </div>
  );
}
