import { UnauthorizedError } from './googleAuth';

export class GmailPermissionError extends Error {
  constructor(
    message = 'Izin mengirim email Gmail belum diberikan pada sesi ini. Silakan verifikasi ulang akun Google untuk mengaktifkan pengiriman email.'
  ) {
    super(message);
    this.name = 'GmailPermissionError';
  }
}

function encodeBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function encodeMimeHeader(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function formatTimestampId(date: Date): string {
  try {
    return date.toLocaleString('id-ID', {
      dateStyle: 'full',
      timeStyle: 'short',
    });
  } catch {
    return date.toISOString();
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function generateVerificationCode(): string {
  const array = new Uint32Array(1);
  crypto.getRandomValues(array);
  const num = array[0] % 1000000;
  return num.toString().padStart(6, '0');
}

async function sendRawEmail(
  accessToken: string,
  toEmail: string,
  subject: string,
  htmlBody: string,
  textBody: string
): Promise<void> {
  const boundary = `kasku_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  const safeTo = sanitizeHeaderValue(toEmail);
  const safeSubject = encodeMimeHeader(sanitizeHeaderValue(subject));

  const mimeMessage = [
    `To: ${safeTo}`,
    `Subject: ${safeSubject}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    textBody,
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    htmlBody,
    '',
    `--${boundary}--`,
  ].join('\r\n');

  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw: encodeBase64Url(mimeMessage) }),
  });

  if (res.status === 401) {
    throw new UnauthorizedError();
  }
  if (res.status === 403) {
    throw new GmailPermissionError();
  }
  if (!res.ok) {
    let detail = '';
    try {
      const data = await res.json();
      detail = data?.error?.message || '';
    } catch {
      // ignore json parse failure
    }
    throw new Error(detail || `Gagal mengirim email melalui Gmail (HTTP ${res.status}).`);
  }
}

export async function sendPasswordResetCodeEmail(params: {
  accessToken: string;
  toEmail: string;
  walletName: string;
  verificationCode: string;
  expiresMinutes: number;
  appUrl: string;
}): Promise<void> {
  const { accessToken, toEmail, walletName, verificationCode, expiresMinutes, appUrl } = params;
  const timestamp = formatTimestampId(new Date());
  const subject = `Kode Reset Kata Sandi Dompet "${walletName}" - KasKu`;

  const textBody = [
    'Halo,',
    '',
    `Kami menerima permintaan untuk mengatur ulang kata sandi dompet "${walletName}" di aplikasi KasKu.`,
    '',
    `Kode Verifikasi Anda: ${verificationCode}`,
    `Berlaku selama ${expiresMinutes} menit.`,
    '',
    `Waktu permintaan: ${timestamp}`,
    `Buka KasKu: ${appUrl}`,
    '',
    'Demi keamanan, jangan bagikan kode ini kepada siapa pun. Jika Anda tidak merasa meminta reset kata sandi, abaikan email ini.',
    '',
    'Salam,',
    'KasKu — Pengelola Keuangan',
  ].join('\n');

  const htmlBody = `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; color: #0f172a; background: #f8fafc;">
    <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 28px;">
      <div style="display: inline-block; background: #0f766e; color: #ffffff; font-weight: 700; font-size: 13px; padding: 6px 12px; border-radius: 8px; margin-bottom: 16px;">
        KasKu
      </div>
      <h2 style="margin: 0 0 8px 0; font-size: 18px; color: #0f172a;">Reset Kata Sandi Dompet "${escapeHtml(walletName)}"</h2>
      <p style="margin: 0 0 20px 0; font-size: 14px; line-height: 1.5; color: #475569;">
        Gunakan kode verifikasi berikut di aplikasi KasKu untuk membuat kata sandi baru bagi dompet Anda:
      </p>
      <div style="text-align: center; background: #f0fdfa; border: 1px dashed #14b8a6; border-radius: 12px; padding: 18px; margin-bottom: 20px;">
        <div style="font-family: 'SFMono-Regular', Consolas, monospace; font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #0f766e;">
          ${escapeHtml(verificationCode)}
        </div>
        <div style="font-size: 12px; color: #0f766e; margin-top: 6px;">
          Berlaku selama ${expiresMinutes} menit
        </div>
      </div>
      <p style="margin: 0 0 16px 0; font-size: 12px; color: #64748b;">
        Waktu permintaan: ${escapeHtml(timestamp)}
      </p>
      <a href="${escapeHtml(appUrl)}" style="display: inline-block; background: #0f766e; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 13px; padding: 10px 18px; border-radius: 10px;">
        Buka KasKu
      </a>
      <p style="margin: 20px 0 0 0; font-size: 12px; line-height: 1.5; color: #94a3b8; border-top: 1px solid #f1f5f9; padding-top: 14px;">
        Jangan bagikan kode ini kepada siapa pun. Jika Anda tidak merasa meminta reset kata sandi, silakan abaikan email ini.
      </p>
    </div>
  </div>`;

  await sendRawEmail(accessToken, toEmail, subject, htmlBody, textBody);
}

export async function sendPasswordChangedNotificationEmail(params: {
  accessToken: string;
  toEmail: string;
  walletName: string;
  action: 'changed' | 'removed';
  appUrl: string;
}): Promise<void> {
  const { accessToken, toEmail, walletName, action, appUrl } = params;
  const timestamp = formatTimestampId(new Date());
  const isRemoved = action === 'removed';
  const subject = isRemoved
    ? `Kata Sandi Dompet "${walletName}" Dihapus - KasKu`
    : `Kata Sandi Dompet "${walletName}" Berhasil Diperbarui - KasKu`;

  const statusText = isRemoved
    ? `Kata sandi untuk dompet "${walletName}" telah dihapus sehingga dompet kini terbuka untuk semua pengguna.`
    : `Kata sandi baru untuk dompet "${walletName}" telah berhasil dibuat dan dienkripsi.`;

  const textBody = [
    'Halo,',
    '',
    statusText,
    '',
    `Waktu perubahan: ${timestamp}`,
    `Buka KasKu: ${appUrl}`,
    '',
    isRemoved
      ? 'Jika Anda tidak melakukan perubahan ini, segera masuk ke KasKu dan tambahkan kata sandi baru.'
      : 'Demi keamanan, kata sandi baru tidak ditampilkan dalam email ini. Jika Anda tidak melakukan perubahan ini, segera masuk ke KasKu untuk mengatur ulang kata sandi.',
    '',
    'Salam,',
    'KasKu — Pengelola Keuangan',
  ].join('\n');

  const htmlBody = `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; color: #0f172a; background: #f8fafc;">
    <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 28px;">
      <div style="display: inline-block; background: #0f766e; color: #ffffff; font-weight: 700; font-size: 13px; padding: 6px 12px; border-radius: 8px; margin-bottom: 16px;">
        KasKu
      </div>
      <h2 style="margin: 0 0 8px 0; font-size: 18px; color: #0f172a;">
        ${isRemoved ? 'Kata Sandi Dompet Dihapus' : 'Kata Sandi Dompet Diperbarui'}
      </h2>
      <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.5; color: #475569;">
        ${escapeHtml(statusText)}
      </p>
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; margin-bottom: 18px; font-size: 13px; color: #334155;">
        <strong>Waktu:</strong> ${escapeHtml(timestamp)}<br/>
        <strong>Dompet:</strong> ${escapeHtml(walletName)}
      </div>
      <a href="${escapeHtml(appUrl)}" style="display: inline-block; background: #0f766e; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 13px; padding: 10px 18px; border-radius: 10px;">
        Buka KasKu
      </a>
      <p style="margin: 20px 0 0 0; font-size: 12px; line-height: 1.5; color: #94a3b8; border-top: 1px solid #f1f5f9; padding-top: 14px;">
        ${
          isRemoved
            ? 'Jika Anda tidak melakukan perubahan ini, segera masuk ke KasKu dan tambahkan kata sandi baru.'
            : 'Demi keamanan, kata sandi baru tidak ditampilkan dalam email ini. Jika Anda tidak merasa mengubah kata sandi, segera atur ulang melalui aplikasi KasKu.'
        }
      </p>
    </div>
  </div>`;

  await sendRawEmail(accessToken, toEmail, subject, htmlBody, textBody);
}

export async function sendResetRequestNoticeEmail(params: {
  accessToken: string;
  toEmail: string;
  walletName: string;
  requesterEmail: string;
  appUrl: string;
}): Promise<void> {
  const { accessToken, toEmail, walletName, requesterEmail, appUrl } = params;
  const timestamp = formatTimestampId(new Date());
  const subject = `Permintaan Akses / Reset Kata Sandi Dompet "${walletName}" - KasKu`;

  const textBody = [
    'Halo,',
    '',
    `Akun ${requesterEmail} baru saja menekan "Lupa kata sandi?" pada dompet "${walletName}" di aplikasi KasKu.`,
    '',
    `Waktu permintaan: ${timestamp}`,
    `Buka KasKu untuk mengatur ulang kata sandi: ${appUrl}`,
    '',
    'Sebagai pembuat dompet, hanya Anda yang dapat mengatur ulang atau membagikan kata sandi baru.',
    '',
    'Salam,',
    'KasKu — Pengelola Keuangan',
  ].join('\n');

  const htmlBody = `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; color: #0f172a; background: #f8fafc;">
    <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 28px;">
      <div style="display: inline-block; background: #0f766e; color: #ffffff; font-weight: 700; font-size: 13px; padding: 6px 12px; border-radius: 8px; margin-bottom: 16px;">
        KasKu
      </div>
      <h2 style="margin: 0 0 8px 0; font-size: 18px; color: #0f172a;">Permintaan Reset Kata Sandi Dompet</h2>
      <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.5; color: #475569;">
        Pengguna <strong>${escapeHtml(requesterEmail)}</strong> baru saja meminta reset kata sandi untuk dompet <strong>"${escapeHtml(walletName)}"</strong>.
      </p>
      <div style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 10px; padding: 12px 14px; margin-bottom: 18px; font-size: 13px; color: #92400e;">
        <strong>Waktu:</strong> ${escapeHtml(timestamp)}
      </div>
      <a href="${escapeHtml(appUrl)}" style="display: inline-block; background: #0f766e; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 13px; padding: 10px 18px; border-radius: 10px;">
        Kelola Kata Sandi di KasKu
      </a>
      <p style="margin: 20px 0 0 0; font-size: 12px; line-height: 1.5; color: #94a3b8; border-top: 1px solid #f1f5f9; padding-top: 14px;">
        Sebagai pembuat dompet, hanya akun Google Anda yang dapat mengatur ulang atau membuat kata sandi baru.
      </p>
    </div>
  </div>`;

  await sendRawEmail(accessToken, toEmail, subject, htmlBody, textBody);
}
