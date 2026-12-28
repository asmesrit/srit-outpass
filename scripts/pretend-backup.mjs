// Marks the local test database as backed up just now, so that starting a new
// academic year and clearing passes can be tried without a server PC.
//
//   npm run local:backup        (while `npm run local` is running)
//
// It only ever talks to the emulator on this computer, never to the real site.

const port = process.env.FIRESTORE_PORT ?? "8088";
const url = `http://127.0.0.1:${port}/v1/projects/demo-srit-outpass/databases/default/documents/backup/state`;
const now = { stringValue: new Date().toISOString() };
const fields = {
  keyCreatedAt: now,
  lastSuccessAt: now,
  coveredTo: now,
  file: { stringValue: "Pretend backup, for testing only" },
  passes: { integerValue: "1000000" },
};

try {
  const res = await fetch(url, {
    method: "PATCH",
    headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    body: JSON.stringify({ fields }),
  });
  if (!res.ok) throw new Error(await res.text());
  console.log("Done. The test app now believes that a backup was saved just now.");
} catch (err) {
  console.error(`Could not reach the test database. Is the app running?\n${err.message}`);
  process.exitCode = 1;
}
