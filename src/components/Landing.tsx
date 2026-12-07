import { useEffect, useMemo, useState } from "react";
import { demoData, demoSettings } from "../demo/data";
import { HABITATS, habitatInfo, useHabitat } from "../lib/habitat";
import { DEFAULT_SETTINGS, Settings } from "../lib/types";
import { Fishbowl } from "./Fishbowl";
import { Icon } from "./Icons";

interface Props {
  hasOwnData: boolean;
  onDemo: () => void;
  onOwn: () => void;
}

const TOUR = [
  { id: "bowl", label: "Fishbowl", icon: Icon.fish, img: "bowl", text: "Every contract in one tank. Size is the ceiling; colour and a badge show health. Hover for details, click to open." },
  { id: "contracts", label: "Contracts", icon: Icon.layers, img: "contracts", text: "IQCs with their task orders and subcontracts beneath, each with utilization against its ceiling and time elapsed." },
  { id: "detail", label: "Contract page", icon: Icon.money, img: "detail", text: "Stage, money and time, flags, the steps each person owns (and what they wait for), payments and linked subks." },
  { id: "pipeline", label: "Pipeline", icon: Icon.board, img: "pipeline", text: "Drafting to closeout on one board. Drag a card to move it along; each card shows its next step and top flag." },
  { id: "reminders", label: "Reminders", icon: Icon.send, img: "reminders", text: "One reminder per person, drafted by Claude or written by you. Save as Outlook drafts or send after confirming." },
  { id: "import", label: "Add from document", icon: Icon.doc, img: "import", text: "Paste an award or modification. Claude fills in the record, deadlines, payments and subks, and points out unusual terms." },
];

const FEATURES = [
  { icon: Icon.fish, title: "The contract fishbowl", text: "Spot trouble at a glance: big red fish with a badge are large contracts at risk. Task orders school around their IQC." },
  { icon: Icon.layers, title: "IQCs, task orders and subks", text: "Track each IQC's ceiling and ordering period, the orders placed under it, and the subcontracts supporting them." },
  { icon: Icon.spark, title: "Health that updates itself", text: "Flags from late payments, renewal deadlines, PoP ending, spending ahead of time, ceilings nearly used and overdue steps." },
  { icon: Icon.board, title: "Every stage on one board", text: "Negotiation, compliance review, signature, execution, renewal, closeout. Move contracts along as they progress." },
  { icon: Icon.send, title: "Reminders that unblock", text: "Steps have owners and dates, and can wait for each other. Nudge the right person, by email, after you confirm." },
  { icon: Icon.doc, title: "Bring in what you already have", text: "Import hundreds of contracts from Excel, CSV or Smartsheet in one go, or paste a single award and let Claude fill in the record." },
];

export function Landing({ hasOwnData, onDemo, onOwn }: Props) {
  const [tour, setTour] = useState(0);
  const [auto, setAuto] = useState(true);
  const [habitat, setHabitat] = useHabitat();
  useEffect(() => {
    if (!auto) return;
    const t = setInterval(() => setTour((i) => (i + 1) % TOUR.length), 5000);
    return () => clearInterval(t);
  }, [auto]);
  const cur = TOUR[tour];
  // A live bowl of the demo portfolio (computed only; nothing is saved).
  const sample = useMemo(() => demoData().contracts, []);
  const sampleSettings = useMemo(() => ({ ...DEFAULT_SETTINGS, ...demoSettings() }) as Settings, []);

  return (
    <div className="landing">
      <div className="landing-glow" aria-hidden />
      <header className="landing-top">
        <div className="brand">
          <img src="./favicon.svg" alt="" width={26} height={26} />
          <strong>Contract Fishbowl</strong>
        </div>
        <nav className="landing-nav">
          <a className="link" href="#tour">
            Tour
          </a>
          <a className="link" href="#features">
            Features
          </a>
          <a className="link" href="https://github.com/JumpyPM/contract-fishbowl" target="_blank" rel="noreferrer">
            GitHub
          </a>
        </nav>
      </header>

      <section className="hero hero-split">
        <div className="hero-copy">
          <p className="eyebrow">
            <span className="eyebrow-dot" aria-hidden /> For contracts and program managers
          </p>
          <h1>
            See every contract's <span className="hl">health</span> at a glance.
          </h1>
          <p className="hero-lede">
            A free, open-source tracker for contracts, IQCs, task orders and subcontracts: ceilings, utilization, periods
            of performance and stages, with flags for what's going wrong and reminders for whoever needs to act.
          </p>
          <div className="cta">
            <button className="cta-primary" onClick={onDemo}>
              <span className="cta-title">
                <Icon.play /> Explore the demo
              </span>
              <span className="cta-sub">A sample portfolio, already filled in. No sign-up, no API key.</span>
            </button>
            <button className="cta-secondary" onClick={onOwn}>
              <span className="cta-title">{hasOwnData ? "Continue with my data →" : "Start with my own data →"}</span>
              <span className="cta-sub">AI helpers use your own Claude API key. Your data stays in your browser.</span>
            </button>
          </div>
        </div>
        <div className="hero-visual">
          <div className="browser hero-bowl">
            <div className="browser-bar" aria-hidden>
              <i />
              <i />
              <i />
              <span>contract {habitatInfo(habitat).home} · live demo</span>
            </div>
            <Fishbowl contracts={sample} all={sample} settings={sampleSettings} paused={false} habitat={habitat} onOpen={onDemo} />
          </div>
          <div className="float-card fc-1" aria-hidden>
            <span className="fc-icon bad">!!</span>
            <span>
              <strong>4 contracts at risk</strong>
              <small>Late payment, option deadline…</small>
            </span>
          </div>
          <div className="float-card fc-2" aria-hidden>
            <span className="fc-icon">
              <Icon.money />
            </span>
            <span>
              <strong>94% of IQC ordered</strong>
              <small>Ceiling increase needed</small>
            </span>
          </div>
          <div className="float-card fc-3" aria-hidden>
            <span className="fc-icon">
              <Icon.send />
            </span>
            <span>
              <strong>6 reminders ready</strong>
              <small>Sent only after you confirm</small>
            </span>
          </div>
          <p className="hero-hint">Hover one. Click it to open the demo.</p>
          <div className="hero-pets" role="radiogroup" aria-label="Animals">
            <span className="muted">Not a fish person?</span>
            {HABITATS.map((h) => (
              <button key={h.id} role="radio" aria-checked={habitat === h.id} className={habitat === h.id ? "on" : ""} onClick={() => setHabitat(h.id)}>
                {h.emoji} {h.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="facts-strip" aria-label="At a glance">
        <div>
          <Icon.user />
          <span>
            <strong>No sign-up</strong> nothing to install
          </span>
        </div>
        <div>
          <Icon.lock />
          <span>
            <strong>Private</strong> runs in your browser
          </span>
        </div>
        <div>
          <Icon.mail />
          <span>
            <strong>Outlook</strong> drafts and sends, after you confirm
          </span>
        </div>
        <div>
          <Icon.code />
          <span>
            <strong>Open source</strong> MIT licence
          </span>
        </div>
      </section>

      <section className="tour" id="tour">
        <h2 className="section-title">Take the tour</h2>
        <div className="tour-tabs" role="tablist" aria-label="Screens">
          {TOUR.map((t, i) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={i === tour}
              className={i === tour ? "on" : ""}
              onClick={() => {
                setTour(i);
                setAuto(false);
              }}
            >
              <t.icon />
              {t.label}
              {i === tour && auto && <span className="tour-progress" key={tour} aria-hidden />}
            </button>
          ))}
        </div>
        <div className="tour-stage" onMouseEnter={() => setAuto(false)}>
          <p className="tour-text">{cur.text}</p>
          <div className="browser">
            <div className="browser-bar" aria-hidden>
              <i />
              <i />
              <i />
              <span>contract fishbowl · {cur.label.toLowerCase()}</span>
            </div>
            <img key={cur.id} className="tour-img" src={`./screens/${cur.img}.jpg`} alt={`Contract Fishbowl: ${cur.label}`} loading="lazy" />
          </div>
          <button className="cta-primary small-cta" onClick={onDemo}>
            <span className="cta-title">
              <Icon.play /> Try it yourself in the demo
            </span>
          </button>
        </div>
      </section>

      <section className="features" id="features">
        {FEATURES.map((f) => (
          <div key={f.title} className="feature">
            <span className="feature-icon">
              <f.icon />
            </span>
            <h3>{f.title}</h3>
            <p>{f.text}</p>
          </div>
        ))}
      </section>

      <section className="how">
        <h2 className="section-title">How it works</h2>
        <ol className="how-steps">
          <li>
            <span className="how-icon">
              <Icon.doc />
            </span>
            <strong>Add contracts</strong>
            <span>Type them in, or paste a contract and let Claude fill in the fields.</span>
          </li>
          <li>
            <span className="how-icon">
              <Icon.fish />
            </span>
            <strong>Watch the bowl</strong>
            <span>Health updates itself from dates, payments, spending and steps.</span>
          </li>
          <li>
            <span className="how-icon">
              <Icon.send />
            </span>
            <strong>Nudge</strong>
            <span>Remind whoever owns the next step, and move contracts through the pipeline.</span>
          </li>
        </ol>
      </section>

      <section className="privacy-strip">
        <span className="privacy-icon">
          <Icon.lock />
        </span>
        <p>
          <strong>No server, no account.</strong> Contract Fishbowl runs entirely in your browser. Contract text goes only
          to Anthropic's API, with your own key, when you use an AI helper, and email goes through your own Outlook
          account if you connect it. The demo sends nothing anywhere.
        </p>
      </section>

      <section className="final-cta">
        <h2>Jump into a sample portfolio in 10 seconds.</h2>
        <button className="cta-primary" onClick={onDemo}>
          <span className="cta-title">
            <Icon.play /> Explore the demo
          </span>
        </button>
      </section>

      <footer className="footer">
        Open source (MIT).{" "}
        <a className="link" href="https://github.com/JumpyPM/contract-fishbowl" target="_blank" rel="noreferrer">
          Source and setup guide on GitHub
        </a>
      </footer>
    </div>
  );
}
