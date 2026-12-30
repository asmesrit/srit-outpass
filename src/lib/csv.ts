/** Excel needs this at the start of a file to show Tamil and other letters correctly. */
export const CSV_START = "\uFEFF";

/**
 * One line of a CSV file. Always a single line, so lines can be counted.
 *
 * Students type some of this text. A spreadsheet would run a cell that starts
 * like a formula, so those get an apostrophe in front. Plain numbers don't.
 */
export function csvLine(cells: string[]): string {
  return (
    cells
      .map((cell) => {
        const flat = cell.replace(/\s*[\r\n]+\s*/g, " ");
        const safe = /^\s*[=+\-@]/.test(flat) && !/^[+-]?\d+(\.\d+)?$/.test(flat) ? `'${flat}` : flat;
        return /[",]|^\s|\s$/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
      })
      .join(",") + "\r\n"
  );
}
