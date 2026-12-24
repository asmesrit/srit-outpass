// Hostel, floor and class names are matched ignoring capitals and extra
// spaces, so "Ground" and " ground " are the same floor everywhere.

export function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

export function isSameName(a: string, b: string): boolean {
  return normalizeName(a) === normalizeName(b);
}

/** The entry of `names` that matches `value`, spelled as it is in the list. */
export function findName(names: string[], value: string | undefined): string | null {
  return value ? (names.find((name) => isSameName(name, value)) ?? null) : null;
}

/** "1 hour", "24 hours" */
export function countOf(n: number, unit: string): string {
  return `${n} ${unit}${n === 1 ? "" : "s"}`;
}

/** "1" is shown as "Floor 1", but "Ground" stays as it is. */
export function floorLabel(floor: string): string {
  return /^\d/.test(floor) ? `Floor ${floor}` : floor;
}

/** Splits "Ground, 1, 2" into names, dropping blanks and repeats. */
export function splitNames(text: string): string[] {
  const names: string[] = [];
  for (const part of text.split(",")) {
    const name = part.trim().replace(/\s+/g, " ");
    if (name && !findName(names, name)) names.push(name);
  }
  return names;
}