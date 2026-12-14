/**
 * Shared multilingual iMessage fill-in form links, HMAC receipt tokens,
 * voice-first prefill fragments, and shareable invite-link footers
 * (`supabase/functions/_shared/imessageFormsAndInvites.ts`).
 *
 * Supports California community languages out of the box:
 *   English (`en`), Spanish (`es`), Chinese (`zh`), Tagalog (`tl`),
 *   Vietnamese (`vi`), Korean (`ko`), and Arabic (`ar`).
 *
 * Pure + Web Crypto HMAC. Deno runtime. Zero `any`, zero em dashes.
 */

export const CANONICAL_PHIL_IMESSAGE_PHONE = '+14156954023';
export const PUBLIC_WEB_ORIGIN = 'https://www.mindlight.studio';
export const RECEIPT_TOKEN_TTL_SECONDS = 7 * 24 * 3600;

export type CommunityLocale = 'en' | 'es' | 'zh' | 'tl' | 'vi' | 'ko' | 'ar';

export interface LocalizedChannelCopy {
  readonly formIntro: (orgName: string) => string;
  readonly voiceEquityHint: string;
  readonly voicePrefilledIntro: (formTitle: string) => string;
  readonly noPublishedForms: (orgName: string) => string;
  readonly inviteHeader: (orgName: string) => string;
  readonly inviteTextPhilLabel: string;
  readonly inviteVolunteerLabel: string;
  readonly inviteSmsFallbackLabel: string;
  readonly receiptConfirmed: (formTitle: string, orgName: string) => string;
}

const COPY: Record<CommunityLocale, LocalizedChannelCopy> = {
  en: {
    formIntro: (org) => `Here is the fill-in form for ${org}:`,
    voiceEquityHint:
      'Prefer speaking? Reply with a voice note in any language and I will pre-fill the questions for you to review and tap Send.',
    voicePrefilledIntro: (title) =>
      `I listened to your voice note and pre-filled "${title}". Tap below to review, edit anything, and press Send:`,
    noPublishedForms: (org) =>
      `${org} does not have an open public form yet, though you can connect or share their links below.`,
    inviteHeader: (org) => `Invite links for ${org} (tap or forward to anyone):`,
    inviteTextPhilLabel: 'Text Phil on iMessage',
    inviteVolunteerLabel: 'Volunteer & community page',
    inviteSmsFallbackLabel: 'Verify phone or connect on Android/Web',
    receiptConfirmed: (title, org) =>
      `Confirmed: your "${title}" submission for ${org} was received. Thank you!`,
  },
  es: {
    formIntro: (org) => `Aqui tiene el formulario para completar de ${org}:`,
    voiceEquityHint:
      'Prefiere hablar? Responda con una nota de voz en su idioma y pre-llenare las preguntas para que las revise y presione Enviar.',
    voicePrefilledIntro: (title) =>
      `Escuche su nota de voz y pre-llene "${title}". Toque abajo para revisar, editar y enviar:`,
    noPublishedForms: (org) =>
      `${org} aun no tiene un formulario publico abierto, pero puede conectarse o compartir los enlaces abajo.`,
    inviteHeader: (org) => `Enlaces de invitacion para ${org} (para compartir):`,
    inviteTextPhilLabel: 'Escribir a Phil por iMessage',
    inviteVolunteerLabel: 'Pagina comunitaria y voluntariado',
    inviteSmsFallbackLabel: 'Verificar telefono o conectar en Android/Web',
    receiptConfirmed: (title, org) =>
      `Confirmado: recibimos su formulario "${title}" para ${org}. Gracias!`,
  },
  zh: {
    formIntro: (org) => `这是 ${org} 的在线填写表格：`,
    voiceEquityHint:
      '更方便语音吗？请直接发送任何语言的语音消息，我会为您预填表格供您核对并点击提交。',
    voicePrefilledIntro: (title) =>
      `我已听取您的语音并预填了“${title}”。请点击下方核对、修改并提交：`,
    noPublishedForms: (org) => `${org} 目前暂无公开表格，您仍可使用并分享下方的邀请链接。`,
    inviteHeader: (org) => `${org} 邀请与连接链接（可转发分享）：`,
    inviteTextPhilLabel: '在 iMessage 联系 Phil',
    inviteVolunteerLabel: '志愿者与社区页面',
    inviteSmsFallbackLabel: '手机验证或安卓/网页连接',
    receiptConfirmed: (title, org) => `已确认：${org} 已收到您提交的“${title}”表格，谢谢！`,
  },
  tl: {
    formIntro: (org) => `Narito ang fill-in form para sa ${org}:`,
    voiceEquityHint:
      'Mas gusto bang magsalita? Mag-reply gamit ang voice note sa kahit anong wika at ipi-prefill ko ang form para ma-review at ma-send mo.',
    voicePrefilledIntro: (title) =>
      `Pinakinggan ko ang iyong voice note at na-prefill ang "${title}". I-tap sa ibaba upang i-review at ipadala:`,
    noPublishedForms: (org) =>
      `Wala pang bukas na pampublikong form ang ${org}, ngunit maaari mong ibahagi ang mga invite link sa ibaba.`,
    inviteHeader: (org) => `Mga invite link para sa ${org} (maaaring ipasa sa iba):`,
    inviteTextPhilLabel: 'I-text si Phil sa iMessage',
    inviteVolunteerLabel: 'Volunteer at community page',
    inviteSmsFallbackLabel: 'I-verify ang telepono o kumonekta sa Android/Web',
    receiptConfirmed: (title, org) =>
      `Kumpirmado: natanggap na ng ${org} ang iyong "${title}" form. Salamat!`,
  },
  vi: {
    formIntro: (org) => `Day la bieu mau dien thong tin cho ${org}:`,
    voiceEquityHint:
      'Ban muon noi hon? Hay gui tin nhan thoai bang bat ky ngon ngu nao, toi se dien san bieu mau de ban kiem tra va nhan Gui.',
    voicePrefilledIntro: (title) =>
      `Toi da nghe tin nhan thoai va dien san "${title}". Cham vao ben duoi de xem lai va gui:`,
    noPublishedForms: (org) =>
      `${org} hien chua mo bieu mau cong khai, nhung ban co the chia se cac lien ket moi ben duoi.`,
    inviteHeader: (org) => `Lien ket moi cho ${org} (chia se cho moi nguoi):`,
    inviteTextPhilLabel: 'Nhan tin cho Phil tren iMessage',
    inviteVolunteerLabel: 'Trang tinh nguyen va cong dong',
    inviteSmsFallbackLabel: 'Xac minh dien thoai hoac ket noi Android/Web',
    receiptConfirmed: (title, org) =>
      `Da xac nhan: ${org} da nhan duoc bieu mau "${title}" cua ban. Cam on ban!`,
  },
  ko: {
    formIntro: (org) => `${org} 작성 양식 링크입니다:`,
    voiceEquityHint:
      '음성이 더 편하신가요? 편하신 언어로 음성 메시지를 보내주시면 양식을 미리 채워 확인 후 제출하실 수 있게 도와드립니다.',
    voicePrefilledIntro: (title) =>
      `음성 메시지를 듣고 "${title}" 양식을 미리 작성했습니다. 아래 링크에서 확인 후 제출해 주세요:`,
    noPublishedForms: (org) =>
      `${org}에 현재 열려 있는 공개 양식이 없지만, 아래 초대 링크로 연결하거나 공유하실 수 있습니다.`,
    inviteHeader: (org) => `${org} 초대 및 연결 링크 (공유 가능):`,
    inviteTextPhilLabel: 'iMessage로 Phil에게 메시지 보내기',
    inviteVolunteerLabel: '자원봉사 및 커뮤니티 페이지',
    inviteSmsFallbackLabel: '전화번호 인증 또는 Android/웹 연결',
    receiptConfirmed: (title, org) =>
      `확인 완료: ${org}의 "${title}" 양식 제출이 접수되었습니다. 감사합니다!`,
  },
  ar: {
    formIntro: (org) => `إليك نموذج التعبئة الخاص بـ ${org}:`,
    voiceEquityHint:
      'هل تفضل التحدث؟ أرسل رسالة صوتية بأي لغة وسأقوم بتعبئة الأسئلة مسبقا لتراجعها وتضغط إرسال.',
    voicePrefilledIntro: (title) =>
      `استمعت إلى رسالتك الصوتية وقمت بتعبئة "${title}" مسبقا. اضغط أدناه للمراجعة والإرسال:`,
    noPublishedForms: (org) =>
      `لا يوجد نموذج عام مفتوح حاليا لدى ${org}، ولكن يمكنك مشاركة روابط الدعوة أدناه.`,
    inviteHeader: (org) => `روابط الدعوة والاتصال لـ ${org}:`,
    inviteTextPhilLabel: 'راسل Phil عبر iMessage',
    inviteVolunteerLabel: 'صفحة التطوع والمجتمع',
    inviteSmsFallbackLabel: 'تأكيد الهاتف أو الاتصال عبر أندرويد والويب',
    receiptConfirmed: (title, org) => `تم التأكيد: استلمت ${org} نموذج "${title}". شكرا لك!`,
  },
};

export function normalizeCommunityLocale(raw?: string | null): CommunityLocale | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const code = raw.trim().toLowerCase().slice(0, 2);
  if (
    code === 'en' ||
    code === 'es' ||
    code === 'zh' ||
    code === 'tl' ||
    code === 'vi' ||
    code === 'ko' ||
    code === 'ar'
  ) {
    return code;
  }
  if (raw.toLowerCase().includes('fil') || raw.toLowerCase().includes('tagalog')) return 'tl';
  return null;
}

/** Detect preferred language from explicit locale, script ranges, or common phrases. */
export function detectCommunityLanguage(
  text: string,
  preferredLocale?: string | null,
): CommunityLocale {
  const explicit = normalizeCommunityLocale(preferredLocale);
  if (explicit) return explicit;
  const s = typeof text === 'string' ? text : '';
  if (/[\u0600-\u06FF]/.test(s)) return 'ar';
  if (/[\uAC00-\uD7AF]/.test(s)) return 'ko';
  if (/[\u4E00-\u9FFF]/.test(s)) return 'zh';
  if (
    /[ăâđêôơưĂÂĐÊÔƠƯ]|[àảãáạèẻẽéẹìỉĩíịòỏõóọùủũúụỳỷỹýỵ]/i.test(s) &&
    /\b(?:của|cho|tôi|biểu mẫu|tình nguyện)\b/i.test(s)
  ) {
    return 'vi';
  }
  if (/\b(?:kailangan|tulong|mag-apply|para\s+sa|kamusta|salamat|pormularyo)\b/i.test(s)) {
    return 'tl';
  }
  if (
    /[¿¡ñáéíóú]/i.test(s) ||
    /\b(?:hola|formulario|ayuda|necesito|voluntario|inscribirme|invitar|enlace)\b/i.test(s)
  ) {
    return 'es';
  }
  return 'en';
}

export function getLocalizedChannelCopy(locale: CommunityLocale): LocalizedChannelCopy {
  return COPY[locale] ?? COPY.en;
}

const FORM_INTENT_RE =
  /\b(?:fill[\s-]*(?:in|out)|submit\s+a?\s*form|intake\s+form|application\s+form|signup\s+form|sign[\s-]*up\s+form|send\s+(?:me\s+)?(?:the\s+|a\s+)?form|need\s+a?\s*form|formulario|inscripci[oó]n|solicitud|pormularyo|biểu\s*mẫu|表格|申请表|양식|신청서|نموذج|استمارة)\b/i;

const INVITE_INTENT_RE =
  /\b(?:invite\s+links?|share\s+links?|invite\s+(?:people|team|volunteers?|community|members?|others|everyone)|connection\s+links?|enlaces?\s+de\s+invitaci[oó]n|invitar|邀请链接|초대\s*링크|رابط\s*دعوة|invite\s+code)\b/i;

export type FormOrInviteIntent = 'form_and_invite' | 'invite_only' | null;

export function detectFormOrInviteIntent(prompt: string): FormOrInviteIntent {
  const clean = typeof prompt === 'string' ? prompt.trim() : '';
  if (!clean) return null;
  if (FORM_INTENT_RE.test(clean)) return 'form_and_invite';
  if (INVITE_INTENT_RE.test(clean)) return 'invite_only';
  return null;
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(encoded: string): Uint8Array | null {
  try {
    const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const bin = atob(padded + '='.repeat(padLen));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

export function encodeFormPrefillFragment(answers: Record<string, string | string[]>): string {
  const json = JSON.stringify(answers);
  return toBase64Url(new TextEncoder().encode(json));
}

export interface ImessageFormReceiptClaims {
  formId: string;
  nonprofitId: string;
  phone: string;
  lang: CommunityLocale;
  exp: number;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export async function signImessageFormReceiptToken(
  claims: ImessageFormReceiptClaims,
  secret: string,
): Promise<string> {
  const payloadBytes = new TextEncoder().encode(JSON.stringify(claims));
  const payloadB64 = toBase64Url(payloadBytes);
  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadB64));
  return `${payloadB64}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function verifyImessageFormReceiptToken(
  token: string,
  secret: string,
  nowSec = Math.floor(Date.now() / 1000),
): Promise<ImessageFormReceiptClaims | null> {
  if (!token || !secret) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  const sigBytes = fromBase64Url(sigB64);
  const payloadBytes = fromBase64Url(payloadB64);
  if (!sigBytes || !payloadBytes) return null;
  const key = await importHmacKey(secret);
  const ok = await crypto.subtle.verify(
    'HMAC',
    key,
    new Uint8Array(sigBytes).buffer,
    new TextEncoder().encode(payloadB64),
  );
  if (!ok) return null;
  try {
    const parsed = JSON.parse(
      new TextDecoder().decode(payloadBytes),
    ) as Partial<ImessageFormReceiptClaims>;
    if (
      typeof parsed.formId !== 'string' ||
      typeof parsed.nonprofitId !== 'string' ||
      typeof parsed.phone !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < nowSec
    ) {
      return null;
    }
    return {
      formId: parsed.formId,
      nonprofitId: parsed.nonprofitId,
      phone: parsed.phone,
      lang: normalizeCommunityLocale(parsed.lang) ?? 'en',
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function buildPublicFormFillUrl(params: {
  formId: string;
  lang: CommunityLocale;
  receiptToken?: string | null;
  prefillAnswers?: Record<string, string | string[]> | null;
  origin?: string;
}): string {
  const base = (params.origin ?? PUBLIC_WEB_ORIGIN).replace(/\/+$/, '');
  const qs = new URLSearchParams({ lang: params.lang });
  if (params.receiptToken) qs.set('rt', params.receiptToken);
  const hash =
    params.prefillAnswers && Object.keys(params.prefillAnswers).length > 0
      ? `#prefill=${encodeFormPrefillFragment(params.prefillAnswers)}`
      : '';
  return `${base}/f/${encodeURIComponent(params.formId)}?${qs.toString()}${hash}`;
}

export function buildNonprofitInviteFooter(params: {
  nonprofitId: string;
  nonprofitName: string;
  nonprofitSlug?: string | null;
  lang: CommunityLocale;
  philPhone?: string;
}): string {
  const copy = getLocalizedChannelCopy(params.lang);
  const slugOrId = (params.nonprofitSlug ?? '').trim() || params.nonprofitId;
  const philLine = (params.philPhone ?? CANONICAL_PHIL_IMESSAGE_PHONE).trim();
  const starterBody = encodeURIComponent(`Hi Phil, connect me with ${params.nonprofitName}`);
  const imessageStarter = `imessage:${philLine}?body=${starterBody}`;
  const volunteerLink = `${PUBLIC_WEB_ORIGIN}/volunteer/${encodeURIComponent(slugOrId)}?lang=${params.lang}`;
  const connectFallback = `https://mindlight.studio/dashboard?tab=verification:identity&org=${encodeURIComponent(slugOrId)}&lang=${params.lang}`;

  return [
    copy.inviteHeader(params.nonprofitName),
    `• ${copy.inviteTextPhilLabel}: ${imessageStarter}`,
    `• ${copy.inviteVolunteerLabel}: ${volunteerLink}`,
    `• ${copy.inviteSmsFallbackLabel}: ${connectFallback}`,
  ].join('\n');
}
