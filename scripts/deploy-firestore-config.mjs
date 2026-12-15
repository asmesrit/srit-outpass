// Deploys firestore.rules and firestore.indexes.json directly via the
// Firebase/Firestore REST APIs, using the same service-account credentials
// as the Admin SDK (FIREBASE_ADMIN_SA_KEY) — a workaround for the
// `firebase` CLI needing an interactive browser login that isn't available
// in this environment.
//
// Run from the `web/` directory:
//   node --env-file=.env.local scripts/deploy-firestore-config.mjs

import { readFileSync } from "node:fs";
import { initializeApp, cert, getApps } from "firebase-admin/app";

function initAdmin() {
  if (getApps().length) return getApps()[0];
  const key = process.env.FIREBASE_ADMIN_SA_KEY;
  if (!key) {
    console.error("FIREBASE_ADMIN_SA_KEY is not set.");
    process.exit(1);
  }
  return initializeApp({ credential: cert(JSON.parse(key)) });
}

async function main() {
  const app = initAdmin();
  const projectId = app.options.credential.projectId ?? JSON.parse(process.env.FIREBASE_ADMIN_SA_KEY).project_id;
  const { access_token: accessToken } = await app.options.credential.getAccessToken();

  const headers = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  };

  // ---------------------------------------------------------------------
  // Indexes
  // ---------------------------------------------------------------------
  const indexesFile = JSON.parse(readFileSync(new URL("../firestore.indexes.json", import.meta.url)));
  console.log(`Deploying ${indexesFile.indexes.length} index(es)...`);

  for (const index of indexesFile.indexes) {
    const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/default/collectionGroups/${index.collectionGroup}/indexes`;
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({ queryScope: index.queryScope, fields: index.fields }),
    });
    if (res.ok) {
      console.log(`  Created index on ${index.collectionGroup}: ${JSON.stringify(index.fields)}`);
    } else {
      const body = await res.text();
      if (res.status === 409 || body.includes("already exists")) {
        console.log(`  Already exists: ${index.collectionGroup} ${JSON.stringify(index.fields)}`);
      } else {
        console.error(`  Failed (${res.status}) for ${index.collectionGroup}: ${body}`);
      }
    }
  }

  // ---------------------------------------------------------------------
  // Security rules
  // ---------------------------------------------------------------------
  console.log("\nDeploying firestore.rules...");
  const rulesContent = readFileSync(new URL("../firestore.rules", import.meta.url), "utf8");

  const createRulesetRes = await fetch(
    `https://firebaserules.googleapis.com/v1/projects/${projectId}/rulesets`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        source: { files: [{ name: "firestore.rules", content: rulesContent }] },
      }),
    }
  );
  if (!createRulesetRes.ok) {
    console.error(`Failed to create ruleset (${createRulesetRes.status}): ${await createRulesetRes.text()}`);
    process.exit(1);
  }
  const ruleset = await createRulesetRes.json();
  console.log(`  Created ruleset: ${ruleset.name}`);

  const releaseName = `projects/${projectId}/releases/cloud.firestore`;
  const patchRes = await fetch(
    `https://firebaserules.googleapis.com/v1/${releaseName}?updateMask=rulesetName`,
    {
      method: "PATCH",
      headers,
      body: JSON.stringify({ name: releaseName, rulesetName: ruleset.name }),
    }
  );

  if (patchRes.ok) {
    console.log(`  Released ${ruleset.name} to cloud.firestore (updated existing release).`);
  } else {
    const postRes = await fetch(`https://firebaserules.googleapis.com/v1/projects/${projectId}/releases`, {
      method: "POST",
      headers,
      body: JSON.stringify({ name: releaseName, rulesetName: ruleset.name }),
    });
    if (postRes.ok) {
      console.log(`  Released ${ruleset.name} to cloud.firestore (created new release).`);
    } else {
      console.error(`  Failed to release rules (${postRes.status}): ${await postRes.text()}`);
      process.exit(1);
    }
  }

  console.log("\nDone.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
