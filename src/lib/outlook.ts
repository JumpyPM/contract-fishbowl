// Outlook / Microsoft 365 integration through Microsoft Graph, signed in with MSAL in the browser.
// Each deployment needs its own Entra ID (Azure AD) app registration of type "Single-page application";
// see README.md. No data passes through any server other than Microsoft's and Anthropic's.
import type { AccountInfo, PublicClientApplication } from "@azure/msal-browser";

// MSAL is loaded on demand so people who never connect Outlook do not download it.
const msal = () => import("@azure/msal-browser");
import { Settings } from "./types";
import { BUILT_IN_MS_CLIENT_ID } from "../config";
import { demoDelay, isDemo } from "./mode";
import { DEMO_ACCOUNT } from "../demo/outlook";

/** The app ID to use: the one entered in Settings, else the one built into this deployment. */
export function msClientId(settings: Settings): string {
  if (isDemo()) return "demo";
  return settings.msClientId || BUILT_IN_MS_CLIENT_ID;
}

// Permissions are requested step by step, only when a feature needs them (incremental consent):
// signing in asks only for your profile; draft creation is asked for the first time you save a draft,
// and sending only the first time you confirm sending reminders. Nothing is ever sent without that
// confirmation, and this tool never reads your mail or calendar.
const SIGN_IN_SCOPES = ["User.Read"];
const DRAFT_SCOPES = ["Mail.ReadWrite"];
const SEND_SCOPES = ["Mail.Send"]; // only for reminders, only after the person confirms sending
const GRAPH = "https://graph.microsoft.com/v1.0";

let pca: PublicClientApplication | null = null;
let pcaKey = "";

export function redirectUri(): string {
  return window.location.origin + window.location.pathname;
}

async function app(settings: Settings): Promise<PublicClientApplication> {
  if (!msClientId(settings)) throw new Error("Add your Microsoft app (client) ID in Settings to use Outlook.");
  const key = `${msClientId(settings)}|${settings.msAuthority}`;
  if (!pca || pcaKey !== key) {
    const { PublicClientApplication } = await msal();
    pca = new PublicClientApplication({
      auth: {
        clientId: msClientId(settings),
        authority: settings.msAuthority || "https://login.microsoftonline.com/common",
        redirectUri: redirectUri(),
      },
      cache: { cacheLocation: "localStorage" },
    });
    await pca.initialize();
    await pca.handleRedirectPromise().catch(() => null);
    pcaKey = key;
  }
  return pca;
}

const DEMO_SIGNED_IN = "fishbowl:demo:outlook";

export async function currentAccount(settings: Settings): Promise<AccountInfo | null> {
  if (isDemo()) return sessionStorage.getItem(DEMO_SIGNED_IN) ? DEMO_ACCOUNT : null;
  if (!msClientId(settings)) return null;
  const a = await app(settings);
  return a.getActiveAccount() ?? a.getAllAccounts()[0] ?? null;
}

export async function signIn(settings: Settings): Promise<AccountInfo> {
  if (isDemo()) {
    await demoDelay(700);
    sessionStorage.setItem(DEMO_SIGNED_IN, "1");
    return DEMO_ACCOUNT;
  }
  const a = await app(settings);
  const res = await a.loginPopup({ scopes: SIGN_IN_SCOPES, prompt: "select_account" });
  a.setActiveAccount(res.account);
  return res.account;
}

export async function signOut(settings: Settings): Promise<void> {
  if (isDemo()) {
    sessionStorage.removeItem(DEMO_SIGNED_IN);
    return;
  }
  const a = await app(settings);
  const account = await currentAccount(settings);
  // Forget the account in this browser only; no pop-up, and the person stays signed in to Microsoft elsewhere.
  if (account) await a.clearCache({ account });
  a.setActiveAccount(null);
}

async function token(settings: Settings, scopes: string[]): Promise<string> {
  const a = await app(settings);
  const account = await currentAccount(settings);
  if (!account) throw new Error("Sign in to Outlook first.");
  try {
    return (await a.acquireTokenSilent({ scopes, account })).accessToken;
  } catch (e) {
    const { InteractionRequiredAuthError } = await msal();
    if (e instanceof InteractionRequiredAuthError) {
      // First use of a feature that needs a new permission: Microsoft asks the person to approve it.
      return (await a.acquireTokenPopup({ scopes, account })).accessToken;
    }
    throw e;
  }
}

async function graph<T>(settings: Settings, scopes: string[], path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(GRAPH + path, {
    ...init,
    headers: {
      Authorization: `Bearer ${await token(settings, scopes)}`,
      "Content-Type": "application/json",
      Prefer: 'outlook.body-content-type="text"',
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    let msg = res.statusText;
    try {
      msg = ((await res.json()) as { error?: { message?: string } }).error?.message ?? msg;
    } catch {
      /* ignore */
    }
    throw new Error(`Microsoft Graph ${res.status}: ${msg}`);
  }
  // Some calls (such as sending mail, 202 Accepted) return no body.
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export async function createDraft(
  settings: Settings,
  subject: string,
  body: string,
  to: string[],
): Promise<string | null> {
  if (isDemo()) {
    await demoDelay(700); // demo: nothing is created
    return null;
  }
  const msg = await graph<{ webLink?: string }>(settings, DRAFT_SCOPES, "/me/messages", {
    method: "POST",
    body: JSON.stringify({
      subject,
      body: { contentType: "Text", content: body },
      toRecipients: to.filter((t) => t.includes("@")).map((address) => ({ emailAddress: { address } })),
    }),
  });
  return msg.webLink ?? null;
}

/** Sends one email from the signed-in account (it also appears in Sent Items). Only called after the person confirms. */
export async function sendEmail(settings: Settings, subject: string, body: string, to: string[]): Promise<void> {
  if (isDemo()) {
    await demoDelay(700); // demo: nothing is sent
    return;
  }
  const recipients = to.filter((t) => t.includes("@"));
  if (!recipients.length) throw new Error("No valid email address to send to.");
  await graph<void>(settings, SEND_SCOPES, "/me/sendMail", {
    method: "POST",
    body: JSON.stringify({
      message: {
        subject,
        body: { contentType: "Text", content: body },
        toRecipients: recipients.map((address) => ({ emailAddress: { address } })),
      },
      saveToSentItems: true,
    }),
  });
}
