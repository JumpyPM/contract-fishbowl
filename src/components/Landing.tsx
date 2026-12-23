import { useMemo, useState } from "react";
import "../landing.css";
import { demoData, demoSettings } from "../demo/data";
import { HABITATS, habitatInfo, useHabitat } from "../lib/habitat";
import { DEFAULT_SETTINGS, Settings } from "../lib/types";
import { Fishbowl } from "./Fishbowl";
import { PetGlyph } from "./PetGlyph";

interface Props {
  hasOwnData: boolean;
  onDemo: () => void;
  onOwn: () => void;
}

// Real screens from the demo portfolio, with what each one is for.
const SCREENS = [
  { id: "bowl", name: "The bowl", text: "Every active contract at once. Size is the ceiling, colour and a badge are health. Task orders swim near their IQC." },
  { id: "contracts", name: "Contracts", text: "IQCs with their task orders and subcontracts beneath, each with money used against the ceiling and time gone." },
  { id: "detail", name: "A contract", text: "Stage, money and dates, the flags raised, the steps each person owns and what they wait for, payments and linked subks." },
  { id: "pipeline", name: "Pipeline", text: "Drafting to closeout on one board. Drag a card along; closed contracts stay in their own column." },
  { id: "reminders", name: "Reminders", text: "One note per person with overdue or upcoming steps. Drafted by Claude or written by you, sent only once you confirm." },
  { id: "import", name: "Import", text: "Bring in a spreadsheet from Excel, CSV or Smartsheet, match the columns once, and check every row before it's saved." },
];

const FLAGS = [
  "A payment is past due, to you or from you",
  "A renewal or option step is due soon, or already late",
  "The period of performance ends soon with no renewal planned",
  "The start date has passed but it's still being negotiated",
  "Money is being spent faster than time is passing",
  "Task orders have used most of an IQC's ceiling",
  "A step someone owns is overdue",
];

const QUESTIONS = [
  { q: "What does it cost?", a: "Nothing. It's open source. Reading award documents and drafting reminders use your own Claude API key, billed by Anthropic; everything else works without one." },
  { q: "Can I bring in the contracts I already track?", a: "Yes. Import an Excel, CSV or Smartsheet export, or paste rows from a sheet. The import page shows how to lay the sheet out and flags rows that look wrong." },
  { q: "Can my team share one bowl?", a: "Not yet. There's no server, so each copy lives in one person's browser. You can move it between computers with a backup file." },
  { q: "Do I have to have fish?", a: "No. Hamsters in a cage or lizards in a terrarium work the same way. Pick one above the bowl." },
];

export function Landing({ hasOwnData, onDemo, onOwn }: Props) {
  const [screen, setScreen] = useState(SCREENS[0]);
  const [habitat, setHabitat] = useHabitat();
  // A live bowl of the demo portfolio (computed only; nothing is saved).
  const sample = useMemo(() => demoData().contracts, []);
  const sampleSettings = useMemo(() => ({ ...DEFAULT_SETTINGS, ...demoSettings() }) as Settings, []);
  const pets = habitatInfo(habitat);

  return (
    <div className="landing fb-landing">
      <div className="lp-dark">
        <header className="lp-nav">
          <span className="lp-mark">
            <img src="./favicon.svg" alt="" width={24} height={24} />
            Contract Fishbowl
          </span>
          <nav>
            <a href="#screens">Screens</a>
            <a href="#questions">Questions</a>
            <a href="https://github.com/JumpyPM/contract-fishbowl" target="_blank" rel="noreferrer">
              GitHub
            </a>
          </nav>
        </header>

        <section className="lp-hero">
          <div className="lp-hero-copy">
            <h1>Every contract you manage, in one tank.</h1>
            <p className="lp-lede">
              A tracker for contracts, IQCs, task orders and subcontracts. Each one is an animal: the bigger it is, the larger the ceiling; the redder, the more is going wrong. Open one to see why, and who
              needs a nudge.
            </p>
            <div className="lp-cta">
              <button className="cta-primary" onClick={onDemo}>
                Explore the demo
              </button>
              <button className="cta-secondary" onClick={onOwn}>
                {hasOwnData ? "Continue with my data" : "Start with my own data"} →
              </button>
            </div>
            <p className="lp-note">The demo is a made-up firm with 19 contracts. No sign-up, no API key, and it runs in your browser.</p>
          </div>

          <figure className="lp-bowl">
            <Fishbowl contracts={sample} all={sample} settings={sampleSettings} paused={false} habitat={habitat} onOpen={onDemo} />
            <figcaption>
              <span>The demo portfolio as a {pets.home}. Click one to open it.</span>
              <span className="lp-pets" role="radiogroup" aria-label="Animals">
                {HABITATS.map((h) => (
                  <button key={h.id} role="radio" aria-checked={habitat === h.id} className={habitat === h.id ? "on" : ""} onClick={() => setHabitat(h.id)} title={h.label}>
                    <PetGlyph habitat={h.id} size={20} />
                    <span>{h.label}</span>
                  </button>
                ))}
              </span>
            </figcaption>
          </figure>
        </section>
      </div>

      <section className="lp-band lp-flags">
        <div className="lp-flags-grid">
          <div>
            <h2>What turns a fish red</h2>
            <p className="lp-sub">Health is worked out from the record itself, so it changes as dates pass and money is spent. You can add flags of your own as well.</p>
          </div>
          <ul>
            {FLAGS.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="lp-band lp-screens" id="screens">
        <h2>What's in it</h2>
        <div className="lp-screens-grid">
          <ul className="lp-screen-list" role="tablist" aria-label="Screens">
            {SCREENS.map((s) => (
              <li key={s.id}>
                <button role="tab" aria-selected={s.id === screen.id} className={s.id === screen.id ? "on" : ""} onClick={() => setScreen(s)}>
                  <strong>{s.name}</strong>
                  <span>{s.text}</span>
                </button>
              </li>
            ))}
          </ul>
          <figure className="lp-screen-view">
            <img key={screen.id} className="tour-img" src={`./screens/${screen.id}.jpg`} alt={`Contract Fishbowl: ${screen.name}`} loading="lazy" />
            <figcaption>{screen.name}, from the demo portfolio.</figcaption>
          </figure>
        </div>
      </section>

      <section className="lp-band lp-data">
        <h2>Where your data goes</h2>
        <div className="lp-data-cols">
          <p>
            <strong>Into this browser, and nowhere else by default.</strong> Contracts, steps and payments are saved on this computer. There is no Contract Fishbowl server.
          </p>
          <p>
            <strong>To Anthropic, when you ask Claude.</strong> Only the document you paste, or the steps for a reminder, using your own key.
          </p>
          <p>
            <strong>To Microsoft, if you connect Outlook.</strong> Reminders go out from your own account, and only after you confirm each one.
          </p>
        </div>
      </section>

      <section className="lp-band lp-faq" id="questions">
        <h2>Questions</h2>
        <dl>
          {QUESTIONS.map((x) => (
            <div key={x.q}>
              <dt>{x.q}</dt>
              <dd>{x.a}</dd>
            </div>
          ))}
        </dl>
        <button className="cta-primary" onClick={onDemo}>
          Explore the demo
        </button>
      </section>

      <footer className="lp-foot">
        <span className="lp-mark">
          <img src="./favicon.svg" alt="" width={20} height={20} />
          Contract Fishbowl
        </span>
        <span>Open source under the MIT licence.</span>
        <a href="https://github.com/JumpyPM/contract-fishbowl" target="_blank" rel="noreferrer">
          Source and setup guide on GitHub
        </a>
      </footer>
    </div>
  );
}
