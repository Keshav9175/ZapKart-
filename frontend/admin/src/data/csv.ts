/**
 * Saves rows as a CSV file the browser downloads (opens in Excel or Google Sheets).
 * Each value is quoted, so commas and quotes in names stay inside their cell.
 */
export function downloadCsv(name: string, rows: (string | number)[][]) {
  const text = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  // The BOM makes Excel read ₹ and other non-English letters correctly
  const url = URL.createObjectURL(new Blob(['\uFEFF', text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
