import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** Outside this folder, because the GitHub repository is public. */
export const LOGINS_FILE = fileURLToPath(new URL("../../TESTER_LOGINS.md", import.meta.url));

export function testerPassword() {
  const found = readFileSync(LOGINS_FILE, "utf8").match(/Password for every account:\*\* `([^`]+)`/);
  if (!found) throw new Error(`There is no password in ${LOGINS_FILE}.`);
  return found[1];
}
