import { useEffect, useMemo, useRef, useState } from "react";
import { flagsFor, healthOf, money, pct, utilization } from "../lib/health";
import { Contract, Health, HEALTH_LABEL, KIND_LABEL, Settings, STAGE_LABEL } from "../lib/types";

interface Props {
  contracts: Contract[]; // the fish to show (already filtered)
  all: Contract[]; // the whole portfolio, for parents and IQC utilization
  settings: Settings;
  paused: boolean;
  onOpen: (id: string) => void;
}

const W = 1000;
const H = 480;
const SAND = 34; // height of the sand strip at the bottom

interface Fish {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  dir: 1 | -1;
  seed: number;
}

/** A stable pseudo-random number from a string, so fish start in the same place each visit. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

export const HEALTH_ICON: Record<Health, string> = { healthy: "✓", watch: "!", at_risk: "!!" };

export function Fishbowl({ contracts, all, settings, paused, onOpen }: Props) {
  const reduceMotion = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const sim = useRef(new Map<string, Fish>());
  const nodes = useRef(new Map<string, SVGGElement>());
  const tails = useRef(new Map<string, SVGPolygonElement>());
  const [hover, setHover] = useState<string | null>(null);
  const hoverRef = useRef<string | null>(null);
  hoverRef.current = hover;
  // Fish always swim unless paused. If the computer asks websites to reduce motion, they swim at half speed.
  const pace = reduceMotion ? 0.5 : 1;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const maxCeiling = Math.max(1, ...all.map((c) => c.ceiling));
  const fish = useMemo(
    () =>
      contracts.map((c) => {
        const flags = flagsFor(c, all, settings);
        return {
          c,
          flags,
          health: healthOf(flags),
          r: 9 + 54 * Math.sqrt(Math.max(0, c.ceiling) / maxCeiling),
          u: utilization(c, all),
        };
      }),
    [contracts, all, settings, maxCeiling],
  );
  const radius = useMemo(() => new Map(fish.map((f) => [f.c.id, f.r])), [fish]);
  const parentOf = useMemo(() => new Map(contracts.map((c) => [c.id, c.parentId])), [contracts]);
  // Each top-level fish (and the school around it) gets its own stretch of the bowl, widest first in the middle.
  const home = useMemo(() => {
    const tops = fish.filter((f) => !f.c.parentId || !radius.has(f.c.parentId)).sort((a, b) => a.c.number.localeCompare(b.c.number));
    const weight = (id: string): number => 1 + fish.filter((f) => f.c.parentId === id).reduce((n, f) => n + weight(f.c.id), 0);
    const total = tops.reduce((n, f) => n + weight(f.c.id), 0) || 1;
    const m = new Map<string, number>();
    let acc = 0;
    for (const f of tops) {
      const w = weight(f.c.id);
      m.set(f.c.id, 70 + ((acc + w / 2) / total) * (W - 140));
      acc += w;
    }
    return m;
  }, [fish, radius]);

  // Place new fish: top-level contracts spread across the bowl, children next to their parent.
  const placeAll = () => {
    const tops = fish.filter((f) => !f.c.parentId || !radius.has(f.c.parentId));
    tops.forEach((f, i) => {
      if (sim.current.has(f.c.id)) return;
      const s = hash(f.c.id);
      const x = home.get(f.c.id) ?? ((i + 0.5) / tops.length) * W;
      const y = 80 + hash(f.c.id + "y") * (H - SAND - 160);
      sim.current.set(f.c.id, { x, y, vx: (s - 0.5) * 0.8, vy: 0, phase: s * 6, dir: s > 0.5 ? 1 : -1, seed: s });
    });
    // Children (possibly several levels: IQC → task order → subcontract)
    for (let pass = 0; pass < 3; pass++)
      for (const f of fish) {
        if (sim.current.has(f.c.id) || !f.c.parentId) continue;
        const p = sim.current.get(f.c.parentId);
        if (!p) continue;
        const s = hash(f.c.id);
        const a = s * Math.PI * 2;
        const d = (radius.get(f.c.parentId) ?? 30) + f.r + 20;
        sim.current.set(f.c.id, {
          x: Math.min(W - 60, Math.max(60, p.x + Math.cos(a) * d * 1.4)),
          y: Math.min(H - SAND - 50, Math.max(50, p.y + Math.sin(a) * d)),
          vx: (s - 0.5) * 1.2,
          vy: 0,
          phase: s * 6,
          dir: s > 0.5 ? 1 : -1,
          seed: s,
        });
      }
  };
  placeAll();

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const ids = () => fish.map((f) => f.c.id);

    const step = (now: number) => {
      const dt = (Math.min(3, (now - last) / 16.7) * pace); // in 60 fps frames
      last = now;
      const list = ids();
      for (const id of list) {
        const p = sim.current.get(id)!;
        const r = radius.get(id)!;
        const frozen = pausedRef.current || hoverRef.current === id;
        if (!frozen) {
          // Wander
          p.phase += 0.05 * dt;
          p.vx += Math.cos(p.phase * 0.37 + p.seed * 9) * 0.02 * dt;
          p.vy += Math.sin(p.phase * 0.29 + p.seed * 5) * 0.015 * dt;
          // Top-level fish drift around their own stretch of the bowl
          const hx = home.get(id);
          if (hx != null) p.vx += Math.max(-0.02, Math.min(0.02, (hx - p.x) * 0.0004)) * dt;
          // Stay near the parent (task orders around their IQC, subks near what they support)
          const pid = parentOf.get(id);
          const parent = pid ? sim.current.get(pid) : undefined;
          if (parent) {
            const dx = parent.x - p.x;
            const dy = parent.y - p.y;
            const dist = Math.hypot(dx, dy);
            const want = (radius.get(pid!) ?? 30) + r + 50;
            if (dist > want) {
              p.vx += (dx / dist) * 0.012 * dt * Math.min(3, dist / want);
              p.vy += (dy / dist) * 0.012 * dt * Math.min(3, dist / want);
            }
          }
          // Keep apart
          for (const oid of list) {
            if (oid === id) continue;
            const o = sim.current.get(oid)!;
            const dx = p.x - o.x;
            const dy = p.y - o.y;
            const min = (r + radius.get(oid)!) * 1.25;
            const dist = Math.hypot(dx, dy) || 0.01;
            if (dist < min) {
              p.vx += (dx / dist) * 0.06 * dt * (1 - dist / min);
              p.vy += (dy / dist) * 0.06 * dt * (1 - dist / min);
            }
          }
          // Walls (soft)
          const mx = r * 1.7;
          const my = r * 0.9 + 6;
          if (p.x < mx) p.vx += 0.05 * dt;
          if (p.x > W - mx) p.vx -= 0.05 * dt;
          if (p.y < my) p.vy += 0.05 * dt;
          if (p.y > H - SAND - my) p.vy -= 0.05 * dt;
          // Big fish are slow and calm; small fish dart about
          const max = 0.35 + 22 / (r + 10);
          const sp = Math.hypot(p.vx, p.vy);
          if (sp > max) {
            p.vx = (p.vx / sp) * max;
            p.vy = (p.vy / sp) * max;
          }
          p.vy *= 0.985;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (Math.abs(p.vx) > 0.08) p.dir = p.vx > 0 ? 1 : -1;
        }
        const g = nodes.current.get(id);
        if (g) g.setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
        const body = g?.firstElementChild as SVGGElement | null;
        if (body) body.setAttribute("transform", `scale(${p.dir * r} ${r})`);
        const tail = tails.current.get(id);
        if (tail && !frozen) tail.setAttribute("transform", `rotate(${(Math.sin(p.phase * 3) * 14).toFixed(1)} -0.8 0)`);
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [fish, radius, parentOf, home, pace]);

  const hovered = fish.find((f) => f.c.id === hover);
  const hp = hover ? sim.current.get(hover) : undefined;

  return (
    <div className="bowl">
      <svg viewBox={`0 0 ${W} ${H}`} className="bowl-svg" role="group" aria-label="Contract fishbowl">
        <defs>
          <linearGradient id="water" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="water-top" />
            <stop offset="1" className="water-bottom" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width={W} height={H} fill="url(#water)" />
        <g className="light-rays" aria-hidden>
          <path d="M120 0 L200 0 L120 420 L40 420 Z" />
          <path d="M520 0 L570 0 L640 420 L560 420 Z" />
          <path d="M820 0 L880 0 L800 420 L730 420 Z" />
        </g>
        <path className="sand" d={`M0 ${H - SAND} Q 150 ${H - SAND - 10} 300 ${H - SAND} T 600 ${H - SAND} T 1000 ${H - SAND - 4} L 1000 ${H} L 0 ${H} Z`} aria-hidden />
        <g className="weed" aria-hidden>
          <path d={`M60 ${H - SAND + 4} C 40 ${H - 120} 90 ${H - 160} 64 ${H - 220}`} />
          <path d={`M78 ${H - SAND + 4} C 100 ${H - 110} 60 ${H - 150} 88 ${H - 190}`} />
          <path d={`M930 ${H - SAND + 2} C 910 ${H - 110} 960 ${H - 150} 936 ${H - 200}`} />
          <path d={`M470 ${H - SAND + 2} C 455 ${H - 90} 490 ${H - 110} 474 ${H - 140}`} />
        </g>
        {!paused && (
          <g className="bubbles" aria-hidden>
            {[140, 330, 610, 790, 905].map((x, i) => (
              <circle key={x} cx={x} cy={H - SAND} r={3 + (i % 3)} style={{ animationDelay: `${i * 1.3}s`, animationDuration: `${6 + i}s` }} />
            ))}
          </g>
        )}

        {fish.map(({ c, health, r }) => {
          const p = sim.current.get(c.id)!;
          const label = `${c.number} ${c.title}. ${KIND_LABEL[c.kind]}, ${STAGE_LABEL[c.stage]}, ${HEALTH_LABEL[health]}, ceiling ${money(c.ceiling, settings.currency, true)}`;
          return (
            <g
              key={c.id}
              ref={(el) => {
                if (el) nodes.current.set(c.id, el);
                else nodes.current.delete(c.id);
              }}
              transform={`translate(${p.x} ${p.y})`}
              className={`fish h-${health} k-${c.kind} ${hover === c.id ? "is-hover" : ""}`}
              role="button"
              tabIndex={0}
              aria-label={label}
              onMouseEnter={() => setHover(c.id)}
              onMouseLeave={() => setHover((h) => (h === c.id ? null : h))}
              onFocus={() => setHover(c.id)}
              onBlur={() => setHover((h) => (h === c.id ? null : h))}
              onClick={() => onOpen(c.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onOpen(c.id);
                }
              }}
            >
              <g transform={`scale(${p.dir * r} ${r})`}>
                <polygon
                  ref={(el) => {
                    if (el) tails.current.set(c.id, el);
                    else tails.current.delete(c.id);
                  }}
                  className="fish-tail"
                  points="-0.8,0 -1.55,-0.55 -1.4,0 -1.55,0.55"
                />
                <ellipse className="fish-body" cx="0" cy="0" rx="1" ry="0.6" />
                {c.kind === "iqc" && <path className="fish-stripe" d="M-0.35 -0.55 Q -0.15 0 -0.35 0.55 M0.05 -0.6 Q 0.25 0 0.05 0.6" />}
                <circle className="fish-eye" cx="0.55" cy="-0.14" r="0.12" />
              </g>
              {health !== "healthy" && (
                <g transform={`translate(${r * 0.15} ${-r * 0.6 - 10})`} className="fish-badge">
                  <circle r={health === "at_risk" ? 10 : 8} />
                  <text textAnchor="middle" dy="0.35em">
                    {HEALTH_ICON[health]}
                  </text>
                </g>
              )}
              {r >= 24 && (
                <text className="fish-label" textAnchor="middle" y={r * 0.6 + 15}>
                  {c.number}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {hovered && hp && (
        <div
          className="bowl-tip"
          role="tooltip"
          style={{
            left: `${(hp.x / W) * 100}%`,
            top: `${(hp.y / H) * 100}%`,
            transform: `translate(${hp.x > W * 0.6 ? "calc(-100% - 18px)" : "18px"}, ${hp.y > H * 0.55 ? "-100%" : "0"})`,
          }}
        >
          <div className="tip-top">
            <strong>{hovered.c.number}</strong>
            <span className={`health-pill h-${hovered.health}`}>
              <span aria-hidden>{HEALTH_ICON[hovered.health]}</span> {HEALTH_LABEL[hovered.health]}
            </span>
          </div>
          <div className="tip-title">{hovered.c.title}</div>
          <div className="tip-meta">
            {KIND_LABEL[hovered.c.kind]} · {STAGE_LABEL[hovered.c.stage]} · {hovered.c.counterparty}
          </div>
          <div className="tip-meta">
            Ceiling {money(hovered.c.ceiling, settings.currency, true)} · {pct(hovered.u)} {hovered.c.kind === "iqc" ? "ordered" : "used"}
          </div>
          {hovered.flags.slice(0, 2).map((f, i) => (
            <div key={i} className={`tip-flag sev-${f.severity}`}>
              {f.text}
            </div>
          ))}
          {hovered.flags.length > 2 && <div className="tip-meta">+{hovered.flags.length - 2} more</div>}
          <div className="tip-hint">Click for details</div>
        </div>
      )}
    </div>
  );
}
