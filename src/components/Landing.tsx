interface Props {
  hasOwnData: boolean;
  onDemo: () => void;
  onOwn: () => void;
}

const FEATURES = [
  {
    title: "The contract fishbowl",
    text: "Every contract swims in one tank. Bigger fish have bigger ceilings; colour and a badge show health, worked out from flags like a past-due payment, a renewal deadline or spending ahead of schedule.",
  },
  {
    title: "IQCs, task orders and subks together",
    text: "Track each IQC with its ceiling and ordering period, the task orders placed under it, and the subcontracts that support them. See how much of every ceiling is already used.",
  },
  {
    title: "Every stage, at a glance",
    text: "Drafting, negotiation, compliance review, signature, execution, renewal and closeout on one board. Move a contract along as it progresses.",
  },
  {
    title: "Reminders that get things moving",
    text: "Each step has an owner and a date: review, sign, renew, set a meeting. Claude drafts one polite reminder per person; you save them as Outlook drafts or send them after confirming.",
  },
  {
    title: "Paste a contract, get a record",
    text: "Paste an award, task order or modification. Claude fills in the number, PoP, ceiling, deadlines, payments and subks, and points out unusual terms. You review before saving.",
  },
  {
    title: "A portfolio briefing in seconds",
    text: "Claude summarizes the whole portfolio: what's healthy, what needs attention first, and who should do what this week.",
  },
];

export function Landing({ hasOwnData, onDemo, onOwn }: Props) {
  return (
    <div className="landing">
      <header className="landing-top">
        <div className="brand">
          <img src="./favicon.svg" alt="" width={24} height={24} />
          <strong>Contract Fishbowl</strong>
        </div>
        <a className="link" href="https://github.com/JumpyPM/contract-fishbowl" target="_blank" rel="noreferrer">
          View on GitHub
        </a>
      </header>

      <section className="hero">
        <p className="eyebrow">For contracts and program managers</p>
        <h1>See every contract's health at a glance.</h1>
        <p className="hero-lede">
          Contract Fishbowl is a free, open-source tracker for contracts, IQCs, task orders and subcontracts. It shows
          ceilings, utilization, periods of performance and stages, flags what's going wrong, and reminds the right
          people to act, with Claude's help.
        </p>

        <div className="cta">
          <button className="cta-primary" onClick={onDemo}>
            <span className="cta-title">Explore the demo →</span>
            <span className="cta-sub">A sample portfolio, already filled in. No sign-up, no API key.</span>
          </button>
          <button className="cta-secondary" onClick={onOwn}>
            <span className="cta-title">{hasOwnData ? "Continue with my data" : "Start with my own data"}</span>
            <span className="cta-sub">AI helpers use your own Claude API key. Your data stays in your browser.</span>
          </button>
        </div>
      </section>

      <section className="features">
        {FEATURES.map((f) => (
          <div key={f.title} className="feature">
            <h3>{f.title}</h3>
            <p>{f.text}</p>
          </div>
        ))}
      </section>

      <section className="how">
        <h2>How it works</h2>
        <ol>
          <li>
            <strong>Add contracts.</strong> Type them in, or paste a contract or modification and let Claude fill in the
            fields.
          </li>
          <li>
            <strong>Watch the bowl.</strong> Health updates itself from dates, payments, spending and steps. Click any
            fish for the full record.
          </li>
          <li>
            <strong>Nudge.</strong> Send reminders to whoever owns the next step, and move contracts through the
            pipeline.
          </li>
        </ol>
      </section>

      <section className="privacy-strip">
        <p>
          <strong>No server, no account.</strong> Contract Fishbowl runs entirely in your browser. Contract text goes
          only to Anthropic's API, with your own key, when you use an AI helper, and email goes through your own Outlook
          account if you connect it. The demo sends nothing anywhere.
        </p>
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
