const BYTE_UNITS = ["Bytes", "KB", "MB", "GB", "TB"];

/**
 * Format a byte count using decimal units:
 * KB = 1,000, MB = 1,000,000, GB = 1,000,000,000.
 */
export function formatBytes(bytes) {
  if (bytes == null) return "—";

  const value = Number(bytes);

  if (!Number.isFinite(value) || value < 0) return "—";
  if (value === 0) return "0 Bytes";

  const unitIndex = Math.min(
    Math.floor(Math.log10(value) / 3),
    BYTE_UNITS.length - 1,
  );

  const scaled = value / 1000 ** unitIndex;

  return `${scaled.toFixed(2)} ${BYTE_UNITS[unitIndex]}`;
}
