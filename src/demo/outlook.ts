// The pretend Microsoft account used by the demo. Nothing is sent to Microsoft in the demo.
import type { AccountInfo } from "@azure/msal-browser";

export const DEMO_ACCOUNT = {
  homeAccountId: "demo",
  environment: "demo",
  tenantId: "demo",
  localAccountId: "demo",
  username: "jordan.reyes@bluefin.example",
  name: "Jordan Reyes",
} as AccountInfo;
