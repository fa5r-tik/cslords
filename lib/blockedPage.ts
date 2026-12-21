export type BlockReason = "geo" | "ip" | "waf";

export interface BlockedPageOptions {
  reason?: BlockReason;
  country?: string | null;
  ip?: string | null;
  path?: string | null;
}

const MIX_HOST_WHATSAPP_URL = "https://wa.me/mix.host";

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/`/g, "&#96;");
}

function getReasonCopy(reason: BlockReason) {
  switch (reason) {
    case "ip":
      return {
        badge: "IP BLOCKED • 403",
        titleAr: "تم حظر الوصول من هذا العنوان",
        titleEn: "Access Denied — IP Blocked",
        descAr:
          "تم تفعيل الحظر التلقائي أو اليدوي على عنوان الاتصال الخاص بك لحماية منصة CS Lords وقواعد البيانات. إذا كنت طالبًا وتم حظرك بالخطأ، تواصل مع الدعم الفني لرفع الحظر.",
        descEn:
          "Your IP address has been blocked by CS Lords security protection. If you believe this is a mistake, please reach out on WhatsApp.",
        tipAr: "أرسل لـ Mix Host صورة من هذه الصفحة أو رقم الـ IP الموضح بالأسفل لمراجعة الحظر فوراً.",
      };
    case "waf":
      return {
        badge: "WAF PROTECTION • 403",
        titleAr: "تم إيقاف الطلب أمنياً",
        titleEn: "Access Denied — Security Filter Triggered",
        descAr:
          "رفض جدار الحماية هذا الطلب تلقائياً لاحتوائه على مسار أو مدخلات غير مسموح بها. يرجى استخدام روابط المنصة الرسمية فقط.",
        descEn:
          "This request was blocked by the edge security filter because it matched a restricted pattern or probe.",
        tipAr: "إذا ظهر لك هذا الحظر أثناء تصفح صفحة طبيعية داخل المنصة، تواصل مع Mix Host على واتساب.",
      };
    case "geo":
    default:
      return {
        badge: "EGYPT ONLY • 403",
        titleAr: "عذراً، الوصول متاح من مصر فقط",
        titleEn: "Access Restricted to Egypt (EG) Only",
        descAr:
          "لحماية المنصة من الهجمات الخارجية، الدخول متاح حالياً من عناوين IP داخل جمهورية مصر العربية فقط.",
        descEn:
          "To protect CS Lords infrastructure, access is currently restricted to visitors connecting from Egypt (EG).",
        tipAr:
          "لو أنت داخل مصر: تأكد من إغلاق الـ VPN أو iCloud Private Relay أو أي Proxy ثم أعد المحاولة، أو تواصل مع Mix Host عبر واتساب لإضافتك.",
      };
  }
}

export function buildBlockedHtml(options: BlockedPageOptions = {}): string {
  const reason: BlockReason =
    options.reason === "ip" || options.reason === "waf" || options.reason === "geo"
      ? options.reason
      : "geo";

  const copy = getReasonCopy(reason);
  const safeIp = options.ip ? escapeHtml(options.ip.slice(0, 64)) : "Unknown";
  const safeCountry = options.country ? escapeHtml(options.country.toUpperCase().slice(0, 16)) : "Unverified";
  const safePath = options.path ? escapeHtml(options.path.slice(0, 160)) : "/";
  const safeReason = escapeHtml(reason.toUpperCase());

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex, nofollow" />
  <title>403 Forbidden | CS Lords Security</title>
  <style>
    :root {
      --bg: #05070b;
      --card: rgba(15, 20, 30, 0.82);
      --border: rgba(255, 255, 255, 0.1);
      --blue: #1e6eff;
      --red: #ff2828;
      --whatsapp: #25d366;
      --whatsapp-dark: #16a34a;
      --text: #f8fafc;
      --muted: #94a3b8;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      min-height: 100vh;
      font-family: "Cairo", "Segoe UI", Tahoma, Arial, sans-serif;
      background-color: var(--bg);
      background-image:
        radial-gradient(circle at 18% 18%, rgba(255, 40, 40, 0.14), transparent 42%),
        radial-gradient(circle at 82% 82%, rgba(30, 110, 255, 0.16), transparent 45%);
      color: var(--text);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      line-height: 1.65;
    }

    .container {
      width: 100%;
      max-width: 560px;
    }

    .card {
      position: relative;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 24px;
      padding: 32px 26px;
      backdrop-filter: blur(18px);
      -webkit-backdrop-filter: blur(18px);
      box-shadow:
        0 24px 70px rgba(0, 0, 0, 0.65),
        inset 0 1px 0 rgba(255, 255, 255, 0.08);
      text-align: center;
    }

    .top-brand {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 6px 14px;
      border-radius: 999px;
      background: rgba(30, 110, 255, 0.12);
      border: 1px solid rgba(30, 110, 255, 0.3);
      color: #7fb0ff;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.04em;
      margin-bottom: 22px;
    }

    .shield-wrap {
      width: 72px;
      height: 72px;
      margin: 0 auto 18px;
      border-radius: 20px;
      background: rgba(255, 40, 40, 0.12);
      border: 1px solid rgba(255, 40, 40, 0.35);
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--red);
      box-shadow: 0 0 32px rgba(255, 40, 40, 0.22);
    }

    .status-pill {
      display: inline-block;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.08em;
      color: #ff7b7b;
      background: rgba(255, 40, 40, 0.12);
      border: 1px solid rgba(255, 40, 40, 0.25);
      border-radius: 999px;
      padding: 4px 12px;
      margin-bottom: 12px;
      direction: ltr;
    }

    h1 {
      font-size: clamp(22px, 4vw, 28px);
      font-weight: 800;
      color: #ffffff;
      margin-bottom: 4px;
    }

    .subtitle-en {
      font-size: 14px;
      font-weight: 600;
      color: #93c5fd;
      margin-bottom: 16px;
      direction: ltr;
    }

    .desc {
      font-size: 15px;
      color: #cbd5e1;
      margin-bottom: 10px;
    }

    .desc-en {
      font-size: 13px;
      color: var(--muted);
      margin-bottom: 18px;
      direction: ltr;
    }

    .tip-box {
      background: rgba(30, 110, 255, 0.08);
      border: 1px solid rgba(30, 110, 255, 0.25);
      border-radius: 14px;
      padding: 12px 14px;
      font-size: 13.5px;
      color: #dbeafe;
      margin-bottom: 20px;
      text-align: right;
    }

    .meta-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
      background: rgba(0, 0, 0, 0.35);
      border: 1px solid rgba(255, 255, 255, 0.07);
      border-radius: 14px;
      padding: 12px 14px;
      margin-bottom: 22px;
      direction: ltr;
      text-align: left;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 12px;
    }

    .meta-item span {
      display: block;
      color: var(--muted);
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }

    .meta-item strong {
      color: #e2e8f0;
      word-break: break-all;
      font-weight: 600;
    }

    .actions {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .btn-whatsapp {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      width: 100%;
      padding: 14px 20px;
      border-radius: 14px;
      background: linear-gradient(135deg, var(--whatsapp), var(--whatsapp-dark));
      color: #ffffff;
      font-size: 15px;
      font-weight: 800;
      text-decoration: none;
      box-shadow: 0 10px 28px rgba(37, 211, 102, 0.28);
      transition: transform 0.15s ease, filter 0.15s ease;
    }

    .btn-whatsapp:hover {
      filter: brightness(1.07);
      transform: translateY(-1px);
    }

    .btn-secondary {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      width: 100%;
      padding: 12px 18px;
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.12);
      color: #e2e8f0;
      font-size: 14px;
      font-weight: 700;
      text-decoration: none;
      transition: background 0.15s ease;
    }

    .btn-secondary:hover {
      background: rgba(255, 255, 255, 0.1);
    }

    .footer-note {
      margin-top: 18px;
      font-size: 12px;
      color: var(--muted);
    }

    .footer-note strong {
      color: #ffffff;
    }

    @media (max-width: 480px) {
      .card {
        padding: 24px 18px;
        border-radius: 20px;
      }

      .meta-grid {
        grid-template-columns: 1fr;
      }
    }
  </style>
</head>
<body>
  <main class="container">
    <section class="card" aria-labelledby="blocked-title">
      <div class="top-brand">CS LORDS • SECURITY SHIELD</div>

      <div class="shield-wrap" aria-hidden="true">
        <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
          <path d="M12 8v4"/>
          <path d="M12 16h.01"/>
        </svg>
      </div>

      <div class="status-pill">${copy.badge}</div>

      <h1 id="blocked-title">${copy.titleAr}</h1>
      <p class="subtitle-en">${copy.titleEn}</p>

      <p class="desc">${copy.descAr}</p>
      <p class="desc-en">${copy.descEn}</p>

      <div class="tip-box">${copy.tipAr}</div>

      <div class="meta-grid" aria-label="Request Diagnostics">
        <div class="meta-item">
          <span>Client IP</span>
          <strong>${safeIp}</strong>
        </div>
        <div class="meta-item">
          <span>Country / Policy</span>
          <strong>${safeCountry} • ${safeReason}</strong>
        </div>
        <div class="meta-item" style="grid-column: 1 / -1;">
          <span>Requested Path</span>
          <strong>${safePath}</strong>
        </div>
      </div>

      <div class="actions">
        <a
          class="btn-whatsapp"
          href="${MIX_HOST_WHATSAPP_URL}"
          target="_blank"
          rel="noopener noreferrer"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.49 0 .16 5.33.16 11.9c0 2.1.55 4.15 1.59 5.95L0 24l6.33-1.66a11.86 11.86 0 0 0 5.73 1.46h.01c6.57 0 11.9-5.33 11.9-11.9 0-3.18-1.24-6.17-3.45-8.42ZM12.07 21.79h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.76.98 1-3.66-.24-.37a9.87 9.87 0 0 1-1.51-5.25c0-5.46 4.44-9.9 9.91-9.9a9.84 9.84 0 0 1 7 2.9 9.82 9.82 0 0 1 2.9 7c0 5.46-4.44 9.89-9.9 9.89Zm5.43-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35Z"/>
          </svg>
          <span>تواصل مع Mix Host على واتساب</span>
        </a>

        <a class="btn-secondary" href="/">
          <span>إعادة المحاولة / العودة للرئيسية</span>
        </a>
      </div>

      <p class="footer-note">
        Protected &amp; Hosted by <strong>Mix Host</strong> • CS Lords Platform
      </p>
    </section>
  </main>
</body>
</html>`;
}
