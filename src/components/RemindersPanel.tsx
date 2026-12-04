import { useEffect, useMemo, useState } from "react";
import { draftReminders, ReminderItem, stepContext } from "../lib/claude";
import { daysFromToday, dueLabel, formatDate } from "../lib/dates";
import { isDemo } from "../lib/mode";
import { createDraft, currentAccount, msClientId, sendEmail, signIn } from "../lib/outlook";
import { today, uid } from "../lib/storage";
import { Contract, findPerson, Settings, STEP_LABEL } from "../lib/types";
import { allSteps, waitingFor } from "../lib/health";
import { demoReminders as templateReminders } from "../demo/responses";

interface Props {
  all: Contract[];
  settings: Settings;
  setSettings: (s: Settings) => void;
  onUpsert: (list: Contract[]) => void;
  focusId: string | null;
  clearFocus: () => void;
  goSettings: () => void;
}

interface Draft {
  key: string;
  name: string;
  to: string;
  subject: string;
  body: string;
  include: boolean;
  stepIds: string[];
  own?: boolean;
  state: "idle" | "working" | "sent" | "drafted" | "error";
  error?: string;
}

type Window = "soon" | "all";

export function RemindersPanel({ all, settings, setSettings, onUpsert, focusId, clearFocus, goSettings }: Props) {
  const [win, setWin] = useState<Window>("soon");
  const [chosen, setChosen] = useState<Set<string> | null>(null); // null = default selection
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [sending, setSending] = useState(false);
  const [writing, setWriting] = useState(false);
  const t = today();
  const focus = focusId ? all.find((c) => c.id === focusId) : undefined;
  const me = findPerson(settings.people, settings.myName)?.name ?? settings.myName;
  const isMe = (owner: string) => !!me.trim() && (findPerson(settings.people, owner)?.name ?? owner).trim().toLowerCase() === me.trim().toLowerCase();
  const myOpen = all.reduce((n, c) => n + (c.stage === "closed" ? 0 : c.steps.filter((s) => !s.done && s.owner && isMe(s.owner)).length), 0);

  useEffect(() => {
    if (!msClientId(settings)) return;
    currentAccount(settings)
      .then((a) => setSignedIn(!!a))
      .catch(() => setSignedIn(false));
  }, [settings]);

  // Every open step with a named owner, with the contract it belongs to.
  const items = useMemo(() => {
    const out: (ReminderItem & { contractId: string; lastRemindedAt?: string | null; waiting: string[] })[] = [];
    const index = allSteps(all);
    for (const c of all) {
      if (c.stage === "closed") continue;
      if (focus && c.id !== focus.id) continue;
      for (const s of c.steps) {
        if (s.done || !s.owner.trim()) continue;
        if (isMe(s.owner)) continue; // no reminder emails to yourself
        if (win === "soon" && !focus && (!s.due || daysFromToday(s.due) > 14)) continue;
        out.push({
          id: s.id,
          person: findPerson(settings.people, s.owner)?.name ?? s.owner.trim(),
          kind: STEP_LABEL[s.kind],
          title: s.title,
          due: s.due,
          contract: `${c.number || c.title}`,
          context: stepContext(c),
          contractId: c.id,
          lastRemindedAt: s.lastRemindedAt,
          waiting: waitingFor(s, all, index).map((w) => `${w.step.title}${w.contract.id !== c.id ? ` (${w.contract.number})` : ""}`),
        });
      }
    }
    return out.sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, settings.people, settings.myName, win, focus]);
  const noOwner = all.reduce((n, c) => n + (c.stage === "closed" ? 0 : c.steps.filter((s) => !s.done && !s.owner.trim()).length), 0);

  // Steps still waiting for something else are left out unless you tick them.
  const isChosen = (id: string) => (chosen ? chosen.has(id) : !items.find((i) => i.id === id)?.waiting.length);
  const toggle = (id: string) => {
    const n = new Set(chosen ?? items.filter((i) => !i.waiting.length).map((i) => i.id));
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setChosen(n);
  };
  const people = [...new Set(items.map((i) => i.person))];
  const selectedItems = items.filter((i) => isChosen(i.id));

  const build = async (useClaude: boolean) => {
    setError("");
    setBusy(true);
    setProgress(0);
    try {
      const plain = selectedItems.map(({ contractId: _c, lastRemindedAt: _l, waiting: _w, ...rest }) => rest);
      const r = useClaude ? await draftReminders(settings, plain, setProgress) : templateReminders(settings, plain);
      const valid = new Set(selectedItems.map((i) => i.id));
      setDrafts(
        r.emails.map((e) => ({
          key: uid(),
          name: e.person,
          to: findPerson(settings.people, e.person)?.email ?? "",
          subject: e.subject,
          body: e.body,
          include: true,
          stepIds: e.step_ids.filter((id) => valid.has(id)),
          state: "idle",
        })),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const patch = (key: string, p: Partial<Draft>) => setDrafts((ds) => ds && ds.map((d) => (d.key === key ? { ...d, ...p } : d)));

  /** Remembers an email typed here in the people directory, so it is filled in next time. */
  const rememberEmail = (name: string, email: string) => {
    if (!email.includes("@")) return;
    const p = findPerson(settings.people, name);
    if (p?.email === email) return;
    const list = p ? settings.people.map((x) => (x.id === p.id ? { ...x, email } : x)) : [...settings.people, { id: uid(), name, email, role: "" }];
    setSettings({ ...settings, people: list });
  };

  const markReminded = (d: Draft) => {
    const now = new Date().toISOString();
    const ids = new Set(d.stepIds);
    const changed = all.filter((c) => c.steps.some((s) => ids.has(s.id))).map((c) => ({ ...c, steps: c.steps.map((s) => (ids.has(s.id) ? { ...s, lastRemindedAt: now } : s)) }));
    if (changed.length) onUpsert(changed);
  };

  const selected = (drafts ?? []).filter((d) => d.include && d.state !== "sent" && d.state !== "drafted");
  const sendable = selected.filter((d) => d.to.includes("@"));

  const runAll = async (mode: "send" | "draft") => {
    if (!sendable.length) return;
    if (mode === "send") {
      const names = sendable.map((d) => `${d.name} <${d.to}>`).join("\n");
      if (!confirm(`${isDemo() ? "Demo: nothing is really sent.\n\n" : ""}Send ${sendable.length} reminder${sendable.length === 1 ? "" : "s"} now from your Outlook account?\n\n${names}`)) return;
    }
    setSending(true);
    for (const d of sendable) {
      patch(d.key, { state: "working", error: undefined });
      try {
        if (mode === "send") await sendEmail(settings, d.subject, d.body, [d.to]);
        else await createDraft(settings, d.subject, d.body, [d.to]);
        rememberEmail(d.name, d.to);
        markReminded(d);
        patch(d.key, { state: mode === "send" ? "sent" : "drafted" });
      } catch (e) {
        patch(d.key, { state: "error", error: e instanceof Error ? e.message : String(e) });
      }
    }
    setSending(false);
  };

  return (
    <section className="page narrow">
      <header className="page-head">
        <div>
          <h1>Reminders</h1>
          <p className="lede">Nudge the people who own the next step: review, sign, renew, set a meeting. One email per person. Nothing is sent until you confirm.</p>
        </div>
      </header>

      <div className="row end own-row">
        <button className="btn" onClick={() => setWriting(true)} disabled={writing}>
          ✎ Write my own reminder
        </button>
      </div>
      {writing && (
        <OwnReminder
          settings={settings}
          items={items}
          onCancel={() => setWriting(false)}
          onAdd={(d) => {
            setDrafts((ds) => [{ ...d, key: uid(), include: true, state: "idle", own: true }, ...(ds ?? [])]);
            setWriting(false);
          }}
        />
      )}

      {!drafts && (
        <>
          <div className="toolbar">
            {focus ? (
              <p>
                Steps on <strong>{focus.number || focus.title}</strong>.{" "}
                <button className="link" onClick={clearFocus}>
                  Show all contracts
                </button>
              </p>
            ) : (
              <div className="segmented" role="radiogroup" aria-label="Which steps">
                <button role="radio" aria-checked={win === "soon"} className={win === "soon" ? "on" : ""} onClick={() => setWin("soon")}>
                  Overdue or due in 14 days
                </button>
                <button role="radio" aria-checked={win === "all"} className={win === "all" ? "on" : ""} onClick={() => setWin("all")}>
                  All open steps
                </button>
              </div>
            )}
          </div>

          {items.length === 0 ? (
            <div className="empty card">
              <p className="muted">No open steps with an owner {win === "soon" && !focus ? "are overdue or due in the next 14 days" : "right now"}.</p>
            </div>
          ) : (
            people.map((p) => {
              const mine = items.filter((i) => i.person === p);
              const person = findPerson(settings.people, p);
              return (
                <section key={p} className="card person-card">
                  <div className="card-head">
                    <h2>
                      {p} {person?.role && <span className="muted small">· {person.role}</span>}
                    </h2>
                    {!person?.email && <span className="small text-warn">No email yet</span>}
                  </div>
                  <ul className="step-list">
                    {mine.map((i) => {
                      const late = i.due && i.due < t;
                      return (
                        <li key={i.id}>
                          <input type="checkbox" className="tick" checked={isChosen(i.id)} onChange={() => toggle(i.id)} aria-label={`Include "${i.title}"`} />
                          <span className="step-main">
                            <span className="step-title">
                              <span className="tag">{i.kind}</span> {i.title}
                            </span>
                            {i.waiting.length > 0 && <span className="waits">⧗ Still waiting for {i.waiting.join("; ")}</span>}
                            <span className="sub">
                              {i.contract} · <span className={late ? "text-danger" : ""}>{dueLabel(i.due)}</span>
                              {i.lastRemindedAt && ` · last reminded ${formatDate(i.lastRemindedAt.slice(0, 10))}`}
                            </span>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })
          )}
          {myOpen > 0 && <p className="muted small">Your own {myOpen} open step{myOpen === 1 ? " isn't" : "s aren't"} listed: no reminder emails to yourself.</p>}
          {noOwner > 0 && <p className="muted small">{noOwner} open step{noOwner === 1 ? " has" : "s have"} no owner, so no reminder can go out. Add owners on the contract pages.</p>}

          {items.length > 0 && (
            <div className="send-bar">
              <span className="muted small">
                {selectedItems.length} step{selectedItems.length === 1 ? "" : "s"} for {new Set(selectedItems.map((i) => i.person)).size} people
              </span>
              <div className="row wrap">
                <button className="btn quiet" disabled={busy || !selectedItems.length} onClick={() => build(false)}>
                  Use a simple template
                </button>
                <button className="btn primary" disabled={busy || !selectedItems.length || !settings.apiKey} onClick={() => build(true)}>
                  {busy ? "Drafting…" : "Draft with Claude"}
                </button>
              </div>
            </div>
          )}
          {busy && <p className="hint-line">{progress ? `Claude is writing… ${progress.toLocaleString()} characters so far` : "Claude is drafting…"}</p>}
          {!settings.apiKey && items.length > 0 && (
            <p className="hint-line">
              To have Claude write them, add your API key in{" "}
              <button className="link" onClick={goSettings}>
                Settings
              </button>
              . The simple template works without one.
            </p>
          )}
        </>
      )}

      {error && <div className="callout error">{error}</div>}

      {drafts && (
        <>
          <button className="back link" onClick={() => setDrafts(null)}>
            ← Back to the steps
          </button>
          <div className="email-list">
            {drafts.map((d) => (
              <article key={d.key} className={`email-card ${d.include ? "" : "is-skipped"}`}>
                <div className="email-head">
                  <label className="check">
                    <input type="checkbox" checked={d.include} disabled={d.state === "sent" || d.state === "drafted"} onChange={(e) => patch(d.key, { include: e.target.checked })} />
                    <strong>{d.name}</strong>
                    {d.own && <span className="tag tag-own">Written by you</span>}
                    {d.stepIds.length > 0 && (
                      <span className="tag">
                        {d.stepIds.length} step{d.stepIds.length === 1 ? "" : "s"}
                      </span>
                    )}
                  </label>
                  <span className={`email-state s-${d.state}`}>
                    {d.state === "sent" && (isDemo() ? "Sent (demo: nothing really sent)" : "Sent")}
                    {d.state === "drafted" && (isDemo() ? "Saved to Drafts (demo)" : "Saved to Drafts")}
                    {d.state === "working" && "Working…"}
                  </span>
                </div>
                <div className="field-row">
                  <label className="field">
                    <span>To</span>
                    <input
                      type="email"
                      placeholder={`${d.name.split(" ")[0].toLowerCase()}@company.com`}
                      value={d.to}
                      onChange={(e) => patch(d.key, { to: e.target.value.trim() })}
                      onBlur={(e) => rememberEmail(d.name, e.target.value.trim())}
                    />
                  </label>
                  <label className="field">
                    <span>Subject</span>
                    <input value={d.subject} onChange={(e) => patch(d.key, { subject: e.target.value })} />
                  </label>
                </div>
                <label className="field">
                  <span>Message</span>
                  <textarea rows={Math.min(16, Math.max(6, d.body.split("\n").length + 1))} value={d.body} onChange={(e) => patch(d.key, { body: e.target.value })} />
                </label>
                <div className="email-foot">
                  <button className="link" onClick={() => navigator.clipboard.writeText(`Subject: ${d.subject}\n\n${d.body}`)}>
                    Copy
                  </button>
                  <a
                    className="link"
                    href={`mailto:${d.to}?subject=${encodeURIComponent(d.subject)}&body=${encodeURIComponent(d.body)}`}
                    onClick={() => {
                      rememberEmail(d.name, d.to);
                      markReminded(d);
                    }}
                  >
                    Open in mail app
                  </a>
                  {d.state === "error" && <span className="text-danger small">{d.error}</span>}
                </div>
              </article>
            ))}
          </div>

          <div className="send-bar">
            <span className="muted small">
              {selected.length} selected
              {selected.length > sendable.length && ` · ${selected.length - sendable.length} missing an email address`}
            </span>
            <div className="row wrap">
              {!signedIn ? (
                <button
                  className="btn"
                  onClick={async () => {
                    try {
                      await signIn(settings);
                      setSignedIn(true);
                    } catch (e) {
                      setError(e instanceof Error ? e.message : String(e));
                    }
                  }}
                >
                  Sign in to Outlook to send
                </button>
              ) : (
                <>
                  <button className="btn" disabled={!sendable.length || sending} onClick={() => runAll("draft")}>
                    Save {sendable.length} as Outlook drafts
                  </button>
                  <button className="btn primary" disabled={!sendable.length || sending} onClick={() => runAll("send")}>
                    {sending ? "Working…" : `Send ${sendable.length} now…`}
                  </button>
                </>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

/** A reminder you write yourself: pick the person and (optionally) their steps; the message starts from a short template. */
function OwnReminder({
  settings,
  items,
  onAdd,
  onCancel,
}: {
  settings: Settings;
  items: (ReminderItem & { contractId: string })[];
  onAdd: (d: Pick<Draft, "name" | "to" | "subject" | "body" | "stepIds">) => void;
  onCancel: () => void;
}) {
  const people = [...new Set([...settings.people.map((p) => p.name), ...items.map((i) => i.person)])].filter(Boolean).sort();
  const [name, setName] = useState(people[0] ?? "");
  const resolved = findPerson(settings.people, name)?.name ?? name;
  const theirs = items.filter((i) => i.person === resolved);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [subject, setSubject] = useState("Quick reminder");
  const [body, setBody] = useState("");
  const [touched, setTouched] = useState(false);
  const template = () => {
    const list = items.filter((i) => picked.has(i.id));
    return [
      `Hi ${resolved.split(" ")[0] || "there"},`,
      "",
      list.length ? "A quick reminder about:" : "",
      ...list.map((i, n) => `${n + 1}. ${i.contract}: ${i.title} (${dueLabel(i.due).toLowerCase()})`),
      "",
      "Thanks,",
      [settings.myName, settings.myRole].filter(Boolean).join("\n"),
    ]
      .join("\n")
      .replace(/\n{3,}/g, "\n\n");
  };
  const shown = touched ? body : template();
  return (
    <form
      className="card own-checkin"
      onSubmit={(e) => {
        e.preventDefault();
        if (resolved.trim()) onAdd({ name: resolved.trim(), to: findPerson(settings.people, resolved)?.email ?? "", subject, body: shown, stepIds: [...picked] });
      }}
    >
      <h2>Your own reminder</h2>
      <div className="field-row">
        <label className="field">
          <span>To</span>
          <input
            list="own-reminder-people"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setPicked(new Set());
            }}
          />
          <datalist id="own-reminder-people">
            {people.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </label>
        <label className="field">
          <span>Subject</span>
          <input value={subject} onChange={(e) => setSubject(e.target.value)} />
        </label>
      </div>
      {theirs.length > 0 && (
        <div className="field">
          <span>About which of their steps? (optional)</span>
          <ul className="pick-actions">
            {theirs.map((i) => (
              <li key={i.id}>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={picked.has(i.id)}
                    onChange={(e) => {
                      const n = new Set(picked);
                      if (e.target.checked) n.add(i.id);
                      else n.delete(i.id);
                      setPicked(n);
                    }}
                  />
                  {i.contract}: {i.title} <span className="muted small">· {dueLabel(i.due)}</span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}
      <label className="field">
        <span>Message</span>
        <textarea
          rows={Math.min(14, Math.max(6, shown.split("\n").length + 1))}
          value={shown}
          onChange={(e) => {
            setTouched(true);
            setBody(e.target.value);
          }}
        />
      </label>
      <div className="row end">
        <button type="button" className="btn quiet" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn primary" disabled={!resolved.trim() || !shown.trim()}>
          Add to drafts
        </button>
      </div>
    </form>
  );
}
