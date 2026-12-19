import type { PlacedOrder } from '@/checkout/orders';
import { when } from '@/data/order-rules';
import { paymentWays, rupees } from '@/zapkart';

const W = 595, M = 40, SCALE = 2;

/**
 * The bill as a one-page PDF. It is drawn first and then put in the file as a picture,
 * so names in any language and the rupee sign look right without loading a font.
 */
export function downloadBill(order: PlacedOrder) {
  const { bill, lines, address } = order;
  const H = Math.max(842, 420 + lines.length * 36);
  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No canvas');
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);
  const family = getComputedStyle(document.body).fontFamily;
  const text = (s: string, x: number, y: number, { size = 11, weight = 400, color = '#1d211f', right = false } = {}) => {
    ctx.font = `${weight} ${size}px ${family}`;
    ctx.fillStyle = color;
    ctx.textAlign = right ? 'right' : 'left';
    ctx.fillText(s, x, y, W - 2 * M);
  };
  const rule = (y: number) => { ctx.fillStyle = '#dfe3e1'; ctx.fillRect(M, y, W - 2 * M, 1); };
  const quiet = { color: '#5d6561' };

  text('ZapKart', M, 60, { size: 22, weight: 600, color: '#04814f' });
  text('Bill', W - M, 60, { size: 18, weight: 600, right: true });
  text(`Order ${order.id}`, M, 92, { weight: 600 });
  text(when(order.placedAt), M, 108, quiet);
  text(address.receiver ?? '', W - M, 92, { weight: 600, right: true });
  text(`${address.line}, ${address.pincode}`, W - M, 108, { ...quiet, right: true });
  rule(128);
  let y = 152;
  lines.forEach((l) => {
    text(l.name, M, y, { weight: 500 });
    text(`${l.pack} × ${l.quantity}`, M, y + 14, { ...quiet, size: 10 });
    text(rupees(l.price * l.quantity), W - M, y, { right: true });
    y += 36;
  });
  rule(y - 8);
  y += 14;
  const row = (label: string, value: string, strong = false) => {
    text(label, 340, y, strong ? { size: 13, weight: 600 } : quiet);
    text(value, W - M, y, strong ? { size: 13, weight: 600, right: true } : { right: true });
    y += strong ? 24 : 18;
  };
  row('Items', rupees(bill.itemTotal));
  row('Delivery', bill.delivery ? rupees(bill.delivery) : 'Free');
  row('Handling', rupees(bill.handling));
  if (bill.couponOff) row(`Coupon${order.coupon ? ` ${order.coupon}` : ''}`, `−${rupees(bill.couponOff)}`);
  y += 6;
  row('Total', rupees(bill.total), true);
  text(paymentWays[order.payment].label, 340, y, quiet);
  text('Sample bill from a design prototype.', M, H - 40, { ...quiet, size: 9 });

  const jpeg = Uint8Array.from(atob(canvas.toDataURL('image/jpeg', 0.92).split(',')[1]), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([pdfOf(jpeg, canvas.width, canvas.height, H)], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `ZapKart-bill-${order.id}.pdf`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** The smallest PDF that holds one picture on one page. */
function pdfOf(jpeg: Uint8Array<ArrayBuffer>, width: number, height: number, pageHeight: number): Blob {
  const draw = `q ${W} 0 0 ${pageHeight} 0 0 cm /I Do Q`;
  const objects: (string | Uint8Array<ArrayBuffer>)[][] = [
    ['<< /Type /Catalog /Pages 2 0 R >>'],
    ['<< /Type /Pages /Kids [3 0 R] /Count 1 >>'],
    [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${pageHeight}] /Contents 4 0 R /Resources << /XObject << /I 5 0 R >> >> >>`],
    [`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`],
    [`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`, jpeg, '\nendstream'],
  ];
  const parts: (string | Uint8Array<ArrayBuffer>)[] = ['%PDF-1.4\n'];
  let size = parts[0].length;
  const add = (part: string | Uint8Array<ArrayBuffer>) => { parts.push(part); size += part.length; };
  const starts = objects.map((body, i) => {
    const start = size;
    add(`${i + 1} 0 obj\n`);
    body.forEach(add);
    add('\nendobj\n');
    return start;
  });
  const table = size;
  add(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${starts.map((s) => `${String(s).padStart(10, '0')} 00000 n \n`).join('')}`);
  add(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF`);
  return new Blob(parts);
}
