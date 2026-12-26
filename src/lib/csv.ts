/**
 * Spreadsheets run a cell that starts like a formula. Names come from devices
 * and identity providers, so nobody can rule that out.
 */
const FORMULA = /^[=+\-@\t\r]/;

function cell(value: string, separator: string): string {
  const text = FORMULA.test(value) ? `'${value}` : value;
  return /["\r\n]/.test(text) || text.includes(separator)
    ? `"${text.replaceAll('"', '""')}"`
    : text;
}

export const csvRow = (values: string[], separator: string) =>
  values.map((value) => cell(value, separator)).join(separator) + "\r\n";
