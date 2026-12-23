export function HelpPanel({ goSettings }: { goSettings: () => void }) {
  return (
    <section className="page narrow help">
      <header className="page-head">
        <h1>Help</h1>
      </header>

      <div className="card">
        <h2>Getting started</h2>
        <ol>
          <li>
            In{" "}
            <button className="link" onClick={goSettings}>
              Settings
            </button>
            , add your name and the people who own contract steps, with their emails. An Anthropic API key is optional; it turns on the AI helpers.
          </li>
          <li>
            On <strong>Contracts</strong>, add your IQCs first, then their task orders, then standalone contracts and subcontracts. Have a lot already? Use <strong>Import spreadsheet</strong> (Excel, CSV or Smartsheet). Or paste a contract's text with <strong>Add from document</strong>.
          </li>
          <li>On each contract's page, add steps (who has to review, sign, renew or meet, and by when) and payments.</li>
          <li>
            Watch the <strong>Fishbowl</strong>, move contracts along in <strong>Pipeline</strong>, and nudge people from <strong>Reminders</strong>. Not a fish person? The fish, hamster and lizard buttons above the bowl swap it for a hamster cage or a lizard terrarium; size, colour and badges mean the same. Closed contracts stay in the <strong>Closed</strong> column of Pipeline and in a <strong>Closed</strong> section at the bottom of Contracts.
          </li>
        </ol>
      </div>

      <div className="card">
        <h2>Terms</h2>
        <dl className="facts wide">
          <dt>IQC</dt>
          <dd>Indefinite quantity contract (also IDIQ). An umbrella contract with its own ceiling and ordering period. Work is bought through task orders placed under it.</dd>
          <dt>Task order</dt>
          <dd>An order under an IQC, with its own ceiling, period of performance, pricing and subcontracts.</dd>
          <dt>Subcontract (subk)</dt>
          <dd>A contract where you are the prime and another firm does part of the work. It is linked to the contract or task order it supports.</dd>
          <dt>PoP</dt>
          <dd>Period of performance: the dates the work runs. For an IQC, this is the ordering period.</dd>
          <dt>Ceiling</dt>
          <dd>The most that can be spent or ordered. Fish size in the bowl follows the ceiling.</dd>
          <dt>Obligated</dt>
          <dd>The amount actually funded so far, which can be lower than the ceiling.</dd>
          <dt>Utilization</dt>
          <dd>Spent ÷ ceiling. For an IQC: the task orders' ceilings added up ÷ the IQC ceiling.</dd>
        </dl>
      </div>

      <div className="card">
        <h2>How health is worked out</h2>
        <p className="muted small">Any serious flag makes a contract <strong>at risk</strong> (!!); other flags make it <strong>watch</strong> (!). No flags means <strong>healthy</strong> (✓). Closed contracts have no flags.</p>
        <table className="help-table">
          <thead>
            <tr>
              <th>Flag</th>
              <th>Watch</th>
              <th>Serious</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Payment past due (owed to us or by us)</td>
              <td>Up to 30 days late</td>
              <td>More than 30 days late</td>
            </tr>
            <tr>
              <td>Renewal / option step coming up</td>
              <td>Within the warning window (Settings)</td>
              <td>Within 14 days, or past due</td>
            </tr>
            <tr>
              <td>PoP ends soon with no renewal step</td>
              <td>Within the warning window</td>
              <td>PoP already ended while still in execution</td>
            </tr>
            <tr>
              <td>Planned start passed before signature</td>
              <td>—</td>
              <td>Still in drafting, negotiation, review or signature</td>
            </tr>
            <tr>
              <td>Ceiling used (IQC: ordered)</td>
              <td>90% or more</td>
              <td>100% or more</td>
            </tr>
            <tr>
              <td>Spending ahead of time elapsed</td>
              <td>By more than the points set in Settings</td>
              <td>Spent more than obligated</td>
            </tr>
            <tr>
              <td>Step overdue (review, sign, meeting…)</td>
              <td>Up to 14 days</td>
              <td>More than 14 days</td>
            </tr>
            <tr>
              <td>Your own flags</td>
              <td>Default</td>
              <td>Ticked "Serious"</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="card">
        <h2>Importing many contracts at once</h2>
        <ol className="steps">
          <li>
            Go to <strong>Contracts → Import spreadsheet</strong>. Drop in an Excel (.xlsx) or CSV file, or paste rows copied from Excel, Google Sheets or Smartsheet. Starting from scratch? Download the{" "}
            <a href="./templates/contract-import-template.xlsx" download>
              Excel template
            </a>
            .
          </li>
          <li>Check which field each column holds. Your own column names are fine; the import guesses, and remembers your choices for next time.</li>
          <li>Review the rows: what's new, what updates an existing contract, and any warnings (a date it can't read, a parent it can't find). Nothing is saved until you click Import.</li>
        </ol>
        <p>
          <strong>Set up the sheet first:</strong> one row per contract and one heading row; no total, subtotal or section rows; one contract per cell; notes in their own column, not mixed into amounts or dates; and a
          Parent number column instead of indents. The import page shows a full checklist and the columns it understands, and the review step flags rows that look like totals or headings.
        </p>
        <p>
          Rows are matched to existing contracts by <strong>contract number</strong>, so you can re-import an updated sheet without making copies. Only the columns you import are changed; steps, payments and notes added in the app are kept. To keep
          task orders under their IQC, include a <strong>Parent number</strong> column.
        </p>
        <p>
          <strong>From Smartsheet:</strong> File → Export → Export to Microsoft Excel, then import that file. Smartsheet doesn't let web pages connect to it directly, and Contract Fishbowl has no server, so there's no live link; re-import the export whenever you want to refresh.
        </p>
        <p className="muted small">With more than 80 contracts, the bowl shows the 80 that most need attention. The filters and the Contracts tab show the rest.</p>
      </div>

      <div className="card">
        <h2>Reminders</h2>
        <p>
          Reminders cover open steps that have an owner. Claude (or a simple template) writes one email per person covering all their steps. You can edit each email, then copy it, open it in your mail
          app, save it as an Outlook draft, or send it from Outlook. Sending always asks you to confirm first. Each step remembers when its owner was last reminded.
        </p>
        <p>
          A step can <strong>wait for</strong> another step on the same contract or its parent (for example, a subk renewal waits for the task order renewal). Waiting steps are marked on the contract page and left unticked in Reminders, so you don't chase someone who can't act yet. Use <strong>Write my own reminder</strong> to add an email in your own words; it sits alongside the drafted ones.
        </p>
      </div>

      <div className="card">
        <h2>Privacy and keeping your data safe</h2>
        <ul>
          <li>There is no server and no account. Everything is stored in this browser on this computer.</li>
          <li>When you use an AI helper, the contract text or portfolio details go to Anthropic's API with your own key. Don't paste anything your organization doesn't allow you to share.</li>
          <li>If you connect Outlook, emails go through your own Microsoft account. This tool asks only for permission to create drafts and send mail, and only when you first use each.</li>
          <li>Clearing browser data deletes your contracts. Use Settings → Download backup regularly.</li>
          <li>The demo keeps its data separately from yours and sends nothing anywhere.</li>
        </ul>
      </div>
    </section>
  );
}
