import { useEffect, useMemo, useRef, useState } from "react";
import { flagsFor, healthOf, money, pct, utilization } from "../lib/health";
import { Habitat, habitatInfo } from "../lib/habitat";
import { Contract, Health, HEALTH_LABEL, KIND_LABEL, Settings, STAGE_LABEL } from "../lib/types";

interface Props {
  contracts: Contract[]; // the fish to show (already filtered)
  all: Contract[]; // the whole portfolio, for parents and IQC utilization
  settings: Settings;
  paused: boolean;
  habitat?: Habitat;
  onOpen: (id: string) => void;
}

const W = 1000;
const H = 480;
const SAND = 34; // height of the sand strip at the bottom
// Where the animals can go. Fish use the whole bowl; hamsters and lizards stay on the floor.
const BOUNDS: Record<Habitat, { top: number; bottom: number }> = {
  fish: { top: 0, bottom: H - SAND },
  hamster: { top: 150, bottom: H - 26 },
  lizard: { top: 140, bottom: H - 22 },
};
// How far the badge and label sit above and below the animal, as a share of its size.
const ABOVE: Record<Habitat, number> = { fish: 0.6, hamster: 0.95, lizard: 0.55 };
const BELOW: Record<Habitat, number> = { fish: 0.6, hamster: 0.8, lizard: 0.55 };

interface Fish {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  dir: 1 | -1;
  seed: number;
  angle: number; // heading in degrees (lizards turn to face where they go)
}

/** A stable pseudo-random number from a string, so fish start in the same place each visit. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

export const HEALTH_ICON: Record<Health, string> = { healthy: "✓", watch: "!", at_risk: "!!" };

export function Fishbowl({ contracts, all, settings, paused, habitat = "fish", onOpen }: Props) {
  const reduceMotion = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const sim = useRef(new Map<string, Fish>());
  const nodes = useRef(new Map<string, SVGGElement>());
  const anims = useRef(new Map<string, SVGElement>()); // the part that moves: a tail, or a hopping body
  const layer = useRef<SVGGElement>(null);
  const lastHabitat = useRef(habitat);
  if (lastHabitat.current !== habitat) {
    // New enclosure: put everyone back in their starting places.
    sim.current.clear();
    lastHabitat.current = habitat;
  }
  const { top, bottom } = BOUNDS[habitat];
  const [hover, setHover] = useState<string | null>(null);
  const hoverRef = useRef<string | null>(null);
  hoverRef.current = hover;
  // Fish always swim unless paused. They move at a calm pace, and more slowly still if the computer asks websites to reduce motion.
  const pace = reduceMotion ? 0.11 : 0.22;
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
      const pad = habitat === "fish" ? 80 : 50;
      const y = top + pad + hash(f.c.id + "y") * (bottom - top - 2 * pad);
      sim.current.set(f.c.id, { x, y, vx: (s - 0.5) * 0.8, vy: 0, phase: s * 6, dir: s > 0.5 ? 1 : -1, seed: s, angle: s > 0.5 ? 0 : 180 });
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
          y: Math.min(bottom - 40, Math.max(top + 40, p.y + Math.sin(a) * d)),
          vx: (s - 0.5) * 1.2,
          vy: 0,
          phase: s * 6,
          dir: s > 0.5 ? 1 : -1,
          seed: s,
          angle: s > 0.5 ? 0 : 180,
        });
      }
  };
  placeAll();

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const ids = () => fish.map((f) => f.c.id);
    let frame = 0;
    let order = "";

    const step = (now: number) => {
      const dt = (Math.min(3, (now - last) / 16.7) * pace); // in 60 fps frames
      last = now;
      const list = ids();
      for (const id of list) {
        const p = sim.current.get(id)!;
        const r = radius.get(id)!;
        const frozen = pausedRef.current || hoverRef.current === id;
        // Hamsters scurry in bursts; lizards bask, then dart. Fish keep swimming.
        const go =
          habitat === "fish" ? true : habitat === "hamster" ? Math.sin(p.phase * 0.45 + p.seed * 11) > -0.25 : Math.sin(p.phase * 0.3 + p.seed * 13) > 0.3;
        if (!frozen) {
          // Wander
          p.phase += 0.05 * dt;
          const wander = habitat === "fish" ? 1 : go ? 1.8 : 0;
          p.vx += Math.cos(p.phase * 0.37 + p.seed * 9) * 0.02 * dt * wander;
          p.vy += Math.sin(p.phase * 0.29 + p.seed * 5) * 0.015 * dt * wander;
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
          const myTop = habitat === "fish" ? my : r * 0.3 + 6; // floor animals can stand near the back wall
          if (p.y < top + myTop) p.vy += 0.05 * dt;
          if (p.y > bottom - my) p.vy -= 0.05 * dt;
          // Big ones are slow and calm; small ones dart about
          const max = habitat === "fish" ? 0.35 + 22 / (r + 10) : habitat === "hamster" ? 0.35 + 22 / (r + 10) : 0.4 + 24 / (r + 10);
          if (!go) {
            p.vx *= Math.pow(0.86, dt);
            p.vy *= Math.pow(0.86, dt);
          }
          const sp = Math.hypot(p.vx, p.vy);
          if (sp > max) {
            p.vx = (p.vx / sp) * max;
            p.vy = (p.vy / sp) * max;
          }
          p.vy *= 0.985;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (Math.abs(p.vx) > 0.08) p.dir = p.vx > 0 ? 1 : -1;
          const sp2 = Math.hypot(p.vx, p.vy);
          if (sp2 > 0.08) {
            // Turn gradually toward the direction of travel
            const want = (Math.atan2(p.vy, p.vx) * 180) / Math.PI;
            const diff = ((want - p.angle + 540) % 360) - 180;
            p.angle += diff * Math.min(1, 0.08 * dt);
          }
        }
        const moving = !frozen && Math.hypot(p.vx, p.vy) > 0.12;
        const g = nodes.current.get(id);
        if (g) g.setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
        const body = g?.firstElementChild as SVGGElement | null;
        if (body) {
          if (habitat === "lizard") {
            const wiggle = moving ? Math.sin(p.phase * 5) * 6 : 0;
            body.setAttribute("transform", `rotate(${(p.angle + wiggle).toFixed(1)}) scale(${r} ${r})`);
          } else body.setAttribute("transform", `scale(${p.dir * r} ${r})`);
        }
        const anim = anims.current.get(id);
        if (anim && !frozen) {
          if (habitat === "fish") anim.setAttribute("transform", `rotate(${(Math.sin(p.phase * 3) * 14).toFixed(1)} -0.8 0)`);
          else if (habitat === "hamster") anim.setAttribute("transform", `translate(0 ${moving ? (-Math.abs(Math.sin(p.phase * 5)) * 0.12).toFixed(3) : 0})`);
          else anim.setAttribute("transform", `rotate(${(Math.sin(p.phase * (moving ? 5 : 1.2)) * (moving ? 22 : 8)).toFixed(1)} -0.6 0)`);
        }
      }
      // On the floor, animals nearer the front are drawn over those behind them.
      if (habitat !== "fish" && ++frame % 15 === 0 && !hoverRef.current && layer.current) {
        const sorted = [...list].sort((a, b) => sim.current.get(a)!.y - sim.current.get(b)!.y);
        const key = sorted.join(",");
        if (key !== order) {
          order = key;
          for (const sid of sorted) {
            const n = nodes.current.get(sid);
            if (n && n.parentNode === layer.current) layer.current.appendChild(n);
          }
        }
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [fish, radius, parentOf, home, pace, habitat, top, bottom]);

  const hovered = fish.find((f) => f.c.id === hover);
  const hp = hover ? sim.current.get(hover) : undefined;

  return (
    <div className={`bowl scene-${habitat} ${paused ? "is-paused" : ""}`}>
      <svg viewBox={`0 0 ${W} ${H}`} className="bowl-svg" role="group" aria-label={`Contract ${habitatInfo(habitat).home}`}>
        {habitat === "fish" ? <WaterScene paused={paused} /> : habitat === "hamster" ? <CageScene /> : <TerrariumScene />}
        <g ref={layer}>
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
              <g transform={habitat === "lizard" ? `rotate(${p.angle}) scale(${r} ${r})` : `scale(${p.dir * r} ${r})`}>
                <Critter
                  habitat={habitat}
                  iqc={c.kind === "iqc"}
                  animRef={(el) => {
                    if (el) anims.current.set(c.id, el);
                    else anims.current.delete(c.id);
                  }}
                />
              </g>
              {health !== "healthy" && (
                <g transform={`translate(${r * 0.15} ${-r * ABOVE[habitat] - 10})`} className="fish-badge">
                  <circle r={health === "at_risk" ? 10 : 8} />
                  <text textAnchor="middle" dy="0.35em">
                    {HEALTH_ICON[health]}
                  </text>
                </g>
              )}
              {r >= 24 && (
                <text className="fish-label" textAnchor="middle" y={r * BELOW[habitat] + 15}>
                  {c.number}
                </text>
              )}
            </g>
          );
        })}
        </g>
        {habitat === "hamster" && <CageBars />}
        {habitat === "lizard" && <Glass />}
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

type AnimRef = (el: SVGElement | null) => void;

/** One animal, drawn facing right in a unit box; the caller scales it to the contract's size. */
function Critter({ habitat, iqc, animRef }: { habitat: Habitat; iqc: boolean; animRef: AnimRef }) {
  if (habitat === "hamster")
    return (
      <g ref={animRef}>
        <circle className="fish-tail" cx="0.28" cy="-0.66" r="0.2" />
        <circle className="fish-tail" cx="0.62" cy="-0.56" r="0.17" />
        <circle className="critter-blush" cx="0.28" cy="-0.66" r="0.09" />
        <ellipse className="fish-tail" cx="0.45" cy="0.68" rx="0.15" ry="0.09" />
        <ellipse className="fish-tail" cx="-0.42" cy="0.7" rx="0.15" ry="0.09" />
        <circle className="fish-tail" cx="-1" cy="-0.05" r="0.1" />
        <ellipse className="fish-body" cx="0" cy="0" rx="1" ry="0.75" />
        {iqc && <path className="fish-stripe" d="M-0.5 -0.7 Q -0.3 0 -0.5 0.7 M-0.1 -0.75 Q 0.1 0 -0.1 0.75" />}
        <ellipse className="critter-belly" cx="0.28" cy="0.3" rx="0.52" ry="0.34" />
        <circle className="critter-blush" cx="0.72" cy="0.16" r="0.12" />
        <circle className="critter-eye" cx="0.62" cy="-0.16" r="0.1" />
        <circle className="critter-shine" cx="0.65" cy="-0.19" r="0.035" />
        <circle className="critter-nose" cx="0.98" cy="0" r="0.07" />
        <path className="critter-line" d="M0.95 0.06 L1.28 -0.02 M0.95 0.09 L1.26 0.16" />
      </g>
    );
  if (habitat === "lizard")
    return (
      <g>
        <path ref={animRef} className="fish-tail" d="M-0.55 -0.14 Q -1.15 -0.1 -1.65 0.02 Q -1.15 0.1 -0.55 0.14 Z" />
        <ellipse className="fish-tail" cx="0.48" cy="-0.34" rx="0.07" ry="0.17" transform="rotate(-30 0.48 -0.34)" />
        <ellipse className="fish-tail" cx="0.48" cy="0.34" rx="0.07" ry="0.17" transform="rotate(30 0.48 0.34)" />
        <ellipse className="fish-tail" cx="-0.42" cy="-0.33" rx="0.07" ry="0.17" transform="rotate(30 -0.42 -0.33)" />
        <ellipse className="fish-tail" cx="-0.42" cy="0.33" rx="0.07" ry="0.17" transform="rotate(-30 -0.42 0.33)" />
        <ellipse className="fish-body" cx="0" cy="0" rx="0.72" ry="0.27" />
        <ellipse className="fish-body" cx="0.86" cy="0" rx="0.3" ry="0.21" />
        {iqc ? (
          <path className="fish-stripe" d="M-0.35 -0.24 L-0.35 0.24 M0 -0.26 L0 0.26 M0.35 -0.24 L0.35 0.24" />
        ) : (
          <g className="critter-spots">
            <circle cx="-0.3" cy="-0.08" r="0.05" />
            <circle cx="0.05" cy="0.09" r="0.06" />
            <circle cx="0.35" cy="-0.06" r="0.045" />
          </g>
        )}
        <circle className="critter-eye" cx="0.96" cy="-0.15" r="0.07" />
        <circle className="critter-eye" cx="0.96" cy="0.15" r="0.07" />
        <circle className="critter-shine" cx="0.98" cy="-0.17" r="0.025" />
        <circle className="critter-shine" cx="0.98" cy="0.13" r="0.025" />
      </g>
    );
  return (
    <>
      <polygon ref={animRef} className="fish-tail" points="-0.8,0 -1.55,-0.55 -1.4,0 -1.55,0.55" />
      <ellipse className="fish-body" cx="0" cy="0" rx="1" ry="0.6" />
      {iqc && <path className="fish-stripe" d="M-0.35 -0.55 Q -0.15 0 -0.35 0.55 M0.05 -0.6 Q 0.25 0 0.05 0.6" />}
      <circle className="fish-eye" cx="0.55" cy="-0.14" r="0.12" />
    </>
  );
}

function WaterScene({ paused }: { paused: boolean }) {
  return (
    <>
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
    </>
  );
}

/** Speckles of bedding or sand, the same every visit. */
const SPECKS = Array.from({ length: 140 }, (_, i) => ({
  x: hash("x" + i) * W,
  y: 0.05 + hash("y" + i) * 0.95,
  r: 1.5 + hash("r" + i) * 2.5,
  a: hash("a" + i) * 180,
}));

function CageScene() {
  const floor = BOUNDS.hamster.top - 30;
  return (
    <g aria-hidden>
      <defs>
        <linearGradient id="cage" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="cage-top" />
          <stop offset="1" className="cage-bottom" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width={W} height={H} fill="url(#cage)" />
      {/* Water bottle */}
      <g className="bottle">
        <rect x="64" y="-10" width="40" height="118" rx="14" className="bottle-glass" />
        <rect x="64" y="30" width="40" height="78" rx="14" className="bottle-water" />
        <path d="M84 108 L84 140" className="bottle-spout" />
      </g>
      {/* Bedding */}
      <path className="bedding" d={`M0 ${floor} Q 250 ${floor - 12} 500 ${floor} T 1000 ${floor - 6} L 1000 ${H} L 0 ${H} Z`} />
      <g className="bedding-specks">
        {SPECKS.map((p, i) => (
          <ellipse key={i} cx={p.x} cy={floor + 10 + p.y * (H - floor - 14)} rx={p.r * 1.8} ry={p.r * 0.7} transform={`rotate(${p.a} ${p.x} ${floor + 10 + p.y * (H - floor - 14)})`} />
        ))}
      </g>
      {/* Wooden house */}
      <path className="wood" d={`M180 ${floor + 26} L180 ${floor - 40} Q 250 ${floor - 110} 320 ${floor - 40} L320 ${floor + 26} Z`} />
      <path className="wood-dark" d={`M222 ${floor + 26} L222 ${floor} Q 250 ${floor - 36} 278 ${floor} L278 ${floor + 26} Z`} />
      {/* Exercise wheel */}
      <g className="wheel">
        <path className="wheel-stand" d={`M860 ${floor + 30} L900 260 L940 ${floor + 30}`} />
        <circle cx="900" cy="170" r="92" className="wheel-rim" />
        <g className="wheel-spokes">
          {[0, 30, 60, 90, 120, 150].map((d) => (
            <line key={d} x1="900" y1="78" x2="900" y2="262" transform={`rotate(${d} 900 170)`} />
          ))}
        </g>
        <circle cx="900" cy="170" r="9" className="wheel-hub" />
      </g>
      {/* Food bowl */}
      <ellipse cx="560" cy={floor + 18} rx="56" ry="16" className="food-bowl" />
      <g className="seeds">
        {[-30, -14, 2, 18, 32, -22, 10].map((dx, i) => (
          <ellipse key={i} cx={560 + dx} cy={floor + 12 + (i % 2) * 5} rx="6" ry="3.5" transform={`rotate(${dx * 2} ${560 + dx} ${floor + 12})`} />
        ))}
      </g>
    </g>
  );
}

function CageBars() {
  return (
    <g className="cage-bars" aria-hidden>
      {Array.from({ length: 25 }, (_, i) => (
        <line key={i} x1={20 + i * 40} y1="0" x2={20 + i * 40} y2={H} />
      ))}
      <rect x="0" y="0" width={W} height="8" className="cage-rail" />
      <rect x="0" y={H - 8} width={W} height="8" className="cage-rail" />
    </g>
  );
}

function TerrariumScene() {
  const floor = BOUNDS.lizard.top - 30;
  return (
    <g aria-hidden>
      <defs>
        <linearGradient id="terra" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="terra-top" />
          <stop offset="1" className="terra-bottom" />
        </linearGradient>
        <radialGradient id="lamp">
          <stop offset="0" className="lamp-in" />
          <stop offset="1" className="lamp-out" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width={W} height={H} fill="url(#terra)" />
      <circle cx="820" cy="10" r="260" fill="url(#lamp)" className="lamp-glow" />
      <path className="lamp" d="M770 0 L870 0 L850 26 Q 820 40 790 26 Z" />
      {/* Cactus */}
      <g className="plant">
        <rect x="92" y={floor - 120} width="34" height="150" rx="17" />
        <rect x="60" y={floor - 80} width="22" height="56" rx="11" />
        <rect x="64" y={floor - 34} width="40" height="18" rx="9" />
        <rect x="136" y={floor - 100} width="22" height="50" rx="11" />
        <rect x="114" y={floor - 62} width="40" height="18" rx="9" />
      </g>
      {/* Branch */}
      <path className="branch" d={`M300 ${floor + 10} Q 420 ${floor - 90} 560 ${floor - 70} L 640 ${floor - 110}`} />
      {/* Sand */}
      <path className="terra-sand" d={`M0 ${floor} Q 200 ${floor - 16} 420 ${floor} T 1000 ${floor - 8} L 1000 ${H} L 0 ${H} Z`} />
      <g className="pebbles">
        {SPECKS.slice(0, 70).map((p, i) => (
          <circle key={i} cx={p.x} cy={floor + 12 + p.y * (H - floor - 16)} r={p.r * 0.8} />
        ))}
      </g>
      {/* Basking rocks */}
      <ellipse cx="760" cy={H - 70} rx="110" ry="34" className="rock" />
      <ellipse cx="740" cy={H - 80} rx="70" ry="16" className="rock-top" />
      <ellipse cx="240" cy={H - 40} rx="70" ry="22" className="rock" />
      {/* Succulent */}
      <g className="plant">
        {[-50, -25, 0, 25, 50].map((d) => (
          <ellipse key={d} cx="960" cy={floor + 4} rx="10" ry="34" transform={`rotate(${d} 960 ${floor + 30})`} />
        ))}
      </g>
    </g>
  );
}

function Glass() {
  return (
    <g className="glass" aria-hidden>
      <path d="M140 0 L210 0 L80 480 L10 480 Z" />
      <path d="M240 0 L262 0 L132 480 L110 480 Z" />
      <rect x="0" y="0" width={W} height="10" className="glass-rail" />
    </g>
  );
}
