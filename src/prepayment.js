// A dash from 1C is an explicit zero. A blank is unknown; invalid input is
// returned as undefined so a supplier import can reject it without treating it as zero.
export function parsePrepayment(value) {
  if (value == null) return null;
  if (typeof value === 'string') {
    const text = value.trim();
    if (!text) return null;
    if (/^[-–—−]$/.test(text)) return 0;
    value = Number(text.replace(',', '.'));
  }
  return Number.isFinite(value) && value >= 0 && value <= 100 ? value : undefined;
}
