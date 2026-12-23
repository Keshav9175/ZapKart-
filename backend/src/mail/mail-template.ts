import { mailLogo } from './mail-logo.js';

/** Makes text safe to put inside HTML. */
export const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

// Mail apps ignore style sheets and variables, so the website's colours are written out here and used inline.
const ink = '#171716';
const quiet = '#575653';
const green = '#02854d';
const font = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

/** The logo goes along with every email as a hidden file; the HTML points at it with "cid:". */
export const logoFile = { filename: 'zapkart.png', content: mailLogo, encoding: 'base64' as const, contentType: 'image/png', cid: 'zapkart-logo', contentDisposition: 'inline' as const };

export const paragraph = (html: string) => `<p style="margin:0 0 20px;font-size:16px;line-height:24px;color:${ink}">${html}</p>`;

/** The code in one piece, so it can be selected and copied in one go. */
export const codeBox = (code: string) => `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px"><tr>
    <td align="center" bgcolor="#e3f7ec" style="padding:20px 8px;border-radius:10px;background:#e3f7ec;font-size:34px;line-height:40px;font-weight:700;letter-spacing:8px;text-indent:8px;color:#00613a">${escape(code)}</td>
  </tr></table>`;

export const button = (label: string, link: string) => `
  <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 20px"><tr>
    <td bgcolor="${green}" style="border-radius:8px;background:${green}"><a href="${escape(link)}" style="display:inline-block;padding:12px 20px;font-size:16px;line-height:24px;font-weight:600;color:#ffffff;text-decoration:none">${escape(label)}</a></td>
  </tr></table>`;

export const list = (lines: { text: string; link?: string }[]) => `
  <ul style="margin:0 0 20px;padding-left:20px;font-size:16px;line-height:28px;color:${ink}">${lines.map((l) => `<li>${l.link ? `<a href="${escape(l.link)}" style="color:${green}">${escape(l.text)}</a>` : escape(l.text)}</li>`).join('')}</ul>`;

/**
 * The frame every ZapKart email shares: green bar with the logo, a title, the content and a quiet note.
 * Built from tables because Outlook and some other mail apps don't know modern layout.
 * `preview` is the line inboxes show after the subject. `title` and `note` are plain text; `body` is HTML.
 */
export const emailPage = ({ title, preview, body, note }: { title: string; preview: string; body: string; note: string }) => `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escape(title)}</title></head>
<body style="margin:0;padding:0;background:#faf9f7">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escape(preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#faf9f7" style="background:#faf9f7;${font}"><tr><td align="center" style="padding:24px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px">
    <tr><td bgcolor="${green}" style="padding:20px 24px;border-radius:14px 14px 0 0;background:${green}"><img src="cid:${logoFile.cid}" width="132" height="23" alt="ZapKart" style="display:block;border:0;color:#ffffff;font-size:20px;font-weight:700"></td></tr>
    <tr><td bgcolor="#ffffff" style="padding:28px 24px 24px;border:1px solid #e4e2de;border-top:0;border-radius:0 0 14px 14px;background:#ffffff">
      <h1 style="margin:0 0 12px;font-size:22px;line-height:28px;font-weight:600;color:${ink}">${escape(title)}</h1>
      ${body}
      <p style="margin:0;padding-top:16px;border-top:1px solid #eeece8;font-size:14px;line-height:20px;color:${quiet}">${escape(note)}</p>
    </td></tr>
    <tr><td align="center" style="padding:16px 24px;font-size:12px;line-height:16px;color:${quiet}">ZapKart is a portfolio project, not a real shop.</td></tr>
  </table>
</td></tr></table>
</body>
</html>`;
