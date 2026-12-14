/**
 * Multilingual localization, `#prefill=` decoding, progressive voice dictation,
 * WCAG autofill/inputMode inference, and shareable invite-link builders for
 * `PublicFormPage` and `FormDescriptorFields`.
 *
 * Pure + progressive browser SpeechRecognition wrapper. Zero `any`, zero em dashes.
 */

import type { FormFieldType } from '@/lib/formDescriptorV1';

const DEFAULT_PHIL_IMESSAGE_HANDLE = '+14156954023';

export type SupportedFormLocale = 'en' | 'es' | 'zh' | 'tl' | 'vi' | 'ko' | 'ar';

export const FORM_LANGUAGE_OPTIONS: ReadonlyArray<{
  code: SupportedFormLocale;
  label: string;
  speechLang: string;
  rtl?: boolean;
}> = [
  { code: 'en', label: 'English', speechLang: 'en-US' },
  { code: 'es', label: 'Español', speechLang: 'es-US' },
  { code: 'zh', label: '中文', speechLang: 'zh-CN' },
  { code: 'tl', label: 'Tagalog', speechLang: 'fil-PH' },
  { code: 'vi', label: 'Tiếng Việt', speechLang: 'vi-VN' },
  { code: 'ko', label: '한국어', speechLang: 'ko-KR' },
  { code: 'ar', label: 'العربية', speechLang: 'ar-SA', rtl: true },
];

export interface FormUiStrings {
  loading: string;
  unavailableTitle: string;
  unavailableBody: string;
  sentTitle: string;
  sentDefaultBody: string;
  sendButton: string;
  sendingButton: string;
  failedBanner: string;
  missingRequiredSummary: (count: number) => string;
  requiredFieldAlert: string;
  prefilledNotice: string;
  speakButton: string;
  listeningButton: string;
  yesLabel: string;
  noLabel: string;
  choosePhotoLabel: string;
  photoAttachedLabel: string;
  inviteHeading: string;
  inviteTextPhil: string;
  inviteShareForm: string;
  inviteCopied: string;
  inviteVolunteerPage: string;
  languageBarLabel: string;
}

const STRINGS: Record<SupportedFormLocale, FormUiStrings> = {
  en: {
    loading: 'Loading the form...',
    unavailableTitle: 'This form is not open',
    unavailableBody:
      'The link may have expired, or the organization may have closed it. Ask whoever sent it to you for an updated link.',
    sentTitle: 'Sent. Thank you.',
    sentDefaultBody: 'The team has your answers.',
    sendButton: 'Send',
    sendingButton: 'Sending...',
    failedBanner: 'That did not send. Check your connection and try again.',
    missingRequiredSummary: (n) =>
      `Please complete ${n} required ${n === 1 ? 'question' : 'questions'} highlighted below.`,
    requiredFieldAlert: 'This one is needed before you can send the form.',
    prefilledNotice:
      'Pre-filled from your conversation with Phil. Review or edit anything before tapping Send.',
    speakButton: 'Voice input',
    listeningButton: 'Listening...',
    yesLabel: 'Yes',
    noLabel: 'No',
    choosePhotoLabel: 'Take or attach a photo',
    photoAttachedLabel: 'Photo attached',
    inviteHeading: 'Invite others or connect on iMessage',
    inviteTextPhil: 'Text Phil on iMessage',
    inviteShareForm: 'Copy invite & form link',
    inviteCopied: 'Copied!',
    inviteVolunteerPage: 'Community & volunteer page',
    languageBarLabel: 'Form language',
  },
  es: {
    loading: 'Cargando el formulario...',
    unavailableTitle: 'Este formulario no esta abierto',
    unavailableBody:
      'El enlace puede haber vencido o la organizacion lo cerro. Solicite un enlace actualizado.',
    sentTitle: 'Enviado. Gracias.',
    sentDefaultBody: 'El equipo recibio sus respuestas.',
    sendButton: 'Enviar',
    sendingButton: 'Enviando...',
    failedBanner: 'No se pudo enviar. Revise su conexion e intente de nuevo.',
    missingRequiredSummary: (n) =>
      `Complete ${n} ${n === 1 ? 'pregunta obligatoria' : 'preguntas obligatorias'} abajo.`,
    requiredFieldAlert: 'Esta pregunta es obligatoria.',
    prefilledNotice:
      'Pre-llenado desde su conversacion con Phil. Revise o edite antes de presionar Enviar.',
    speakButton: 'Hablar respuesta',
    listeningButton: 'Escuchando...',
    yesLabel: 'Si',
    noLabel: 'No',
    choosePhotoLabel: 'Tomar o adjuntar foto',
    photoAttachedLabel: 'Foto adjunta',
    inviteHeading: 'Invitar a otros o conectar por iMessage',
    inviteTextPhil: 'Escribir a Phil en iMessage',
    inviteShareForm: 'Copiar enlace de invitacion',
    inviteCopied: 'Copiado!',
    inviteVolunteerPage: 'Pagina comunitaria y voluntariado',
    languageBarLabel: 'Idioma del formulario',
  },
  zh: {
    loading: '正在加载表格...',
    unavailableTitle: '此表格当前未开放',
    unavailableBody: '链接可能已过期或机构已关闭此表格，请联系发送人获取最新链接。',
    sentTitle: '已提交，谢谢！',
    sentDefaultBody: '团队已收到您的填写内容。',
    sendButton: '提交',
    sendingButton: '提交中...',
    failedBanner: '提交未成功，请检查网络后重试。',
    missingRequiredSummary: (n) => `请完成下方标出的 ${n} 个必填问题。`,
    requiredFieldAlert: '此问题为必填项。',
    prefilledNotice: '已根据您与 Phil 的对话预填，请在点击提交前核对或修改。',
    speakButton: '语音输入',
    listeningButton: '正在聆听...',
    yesLabel: '是',
    noLabel: '否',
    choosePhotoLabel: '拍照或上传照片',
    photoAttachedLabel: '已添加照片',
    inviteHeading: '邀请他人或在 iMessage 连接',
    inviteTextPhil: '在 iMessage 联系 Phil',
    inviteShareForm: '复制表格与邀请链接',
    inviteCopied: '已复制！',
    inviteVolunteerPage: '社区与志愿者页面',
    languageBarLabel: '表格语言',
  },
  tl: {
    loading: 'Nilo-load ang form...',
    unavailableTitle: 'Hindi bukas ang form na ito',
    unavailableBody: 'Maaaring nag-expire na ang link o isinara na ito ng organisasyon.',
    sentTitle: 'Naipadala na. Salamat.',
    sentDefaultBody: 'Natanggap na ng team ang iyong mga sagot.',
    sendButton: 'Ipadala',
    sendingButton: 'Ipinapadala...',
    failedBanner: 'Hindi naipadala. Suriin ang iyong koneksyon at subukang muli.',
    missingRequiredSummary: (n) => `Pakisagutan ang ${n} kinakailangang tanong sa ibaba.`,
    requiredFieldAlert: 'Kinakailangan ang tanong na ito.',
    prefilledNotice: 'Na-prefill mula sa usapan mo kay Phil. I-review o i-edit bago ipadala.',
    speakButton: 'Magsalita',
    listeningButton: 'Nakikinig...',
    yesLabel: 'Oo',
    noLabel: 'Hindi',
    choosePhotoLabel: 'Kumuha o maglakip ng larawan',
    photoAttachedLabel: 'May kalakip na larawan',
    inviteHeading: 'Mag-imbita ng iba o kumonekta sa iMessage',
    inviteTextPhil: 'I-text si Phil sa iMessage',
    inviteShareForm: 'Kopyahin ang invite at form link',
    inviteCopied: 'Nakopya!',
    inviteVolunteerPage: 'Volunteer at community page',
    languageBarLabel: 'Wika ng form',
  },
  vi: {
    loading: 'Dang tai bieu mau...',
    unavailableTitle: 'Bieu mau nay hien khong mo',
    unavailableBody: 'Lien ket co the da het han hoac to chuc da dong bieu mau.',
    sentTitle: 'Da gui. Cam on ban.',
    sentDefaultBody: 'Nhom da nhan duoc cau tra loi cua ban.',
    sendButton: 'Gui',
    sendingButton: 'Dang gui...',
    failedBanner: 'Khong gui duoc. Vui long kiem tra ket noi va thu lai.',
    missingRequiredSummary: (n) => `Vui long hoan thanh ${n} cau hoi bat buoc ben duoi.`,
    requiredFieldAlert: 'Cau hoi nay la bat buoc.',
    prefilledNotice: 'Da dien san tu cuoc tro chuyen voi Phil. Vui long kiem tra truoc khi Gui.',
    speakButton: 'Nhap bang giong noi',
    listeningButton: 'Dang nghe...',
    yesLabel: 'Co',
    noLabel: 'Khong',
    choosePhotoLabel: 'Chup hoac dinh kem anh',
    photoAttachedLabel: 'Da dinh kem anh',
    inviteHeading: 'Moi nguoi khac hoac ket noi qua iMessage',
    inviteTextPhil: 'Nhan tin cho Phil tren iMessage',
    inviteShareForm: 'Sao chep lien ket moi va bieu mau',
    inviteCopied: 'Da sao chep!',
    inviteVolunteerPage: 'Trang tinh nguyen va cong dong',
    languageBarLabel: 'Ngon ngu bieu mau',
  },
  ko: {
    loading: '양식을 불러오는 중...',
    unavailableTitle: '현재 열려 있지 않은 양식입니다',
    unavailableBody: '링크가 만료되었거나 기관에서 양식을 마감했을 수 있습니다.',
    sentTitle: '제출되었습니다. 감사합니다.',
    sentDefaultBody: '담당 팀에 답변이 전달되었습니다.',
    sendButton: '제출하기',
    sendingButton: '제출 중...',
    failedBanner: '전송하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.',
    missingRequiredSummary: (n) => `아래 표시된 필수 질문 ${n}개를 작성해 주세요.`,
    requiredFieldAlert: '필수 입력 항목입니다.',
    prefilledNotice: 'Phil과의 대화에서 미리 채워졌습니다. 제출 전 내용을 확인하거나 수정하세요.',
    speakButton: '음성 입력',
    listeningButton: '듣는 중...',
    yesLabel: '예',
    noLabel: '아니오',
    choosePhotoLabel: '사진 촬영 또는 첨부',
    photoAttachedLabel: '사진 첨부됨',
    inviteHeading: '초대 링크 공유 또는 iMessage 연결',
    inviteTextPhil: 'iMessage로 Phil에게 연락하기',
    inviteShareForm: '양식 및 초대 링크 복사',
    inviteCopied: '복사됨!',
    inviteVolunteerPage: '자원봉사 및 커뮤니티 페이지',
    languageBarLabel: '양식 언어',
  },
  ar: {
    loading: 'جار تحميل النموذج...',
    unavailableTitle: 'هذا النموذج غير متاح حاليا',
    unavailableBody: 'ربما انتهت صلاحية الرابط أو أغلقت المؤسسة النموذج.',
    sentTitle: 'تم الإرسال. شكرا لك.',
    sentDefaultBody: 'استلم الفريق إجاباتك.',
    sendButton: 'إرسال',
    sendingButton: 'جار الإرسال...',
    failedBanner: 'تعذر الإرسال. تحقق من اتصالك وحاول مرة أخرى.',
    missingRequiredSummary: (n) => `يرجى إكمال ${n} من الأسئلة المطلوبة أدناه.`,
    requiredFieldAlert: 'هذا السؤال مطلوب.',
    prefilledNotice: 'تمت التعبئة مسبقا من محادثتك مع Phil. راجع أو عدل قبل الضغط على إرسال.',
    speakButton: 'إدخال صوتي',
    listeningButton: 'جار الاستماع...',
    yesLabel: 'نعم',
    noLabel: 'لا',
    choosePhotoLabel: 'التقاط أو إرفاق صورة',
    photoAttachedLabel: 'تم إرفاق الصورة',
    inviteHeading: 'دعوة الآخرين أو التواصل عبر iMessage',
    inviteTextPhil: 'مراسلة Phil عبر iMessage',
    inviteShareForm: 'نسخ رابط الدعوة والنموذج',
    inviteCopied: 'تم النسخ!',
    inviteVolunteerPage: 'صفحة التطوع والمجتمع',
    languageBarLabel: 'لغة النموذج',
  },
};

export function resolveFormLocale(
  queryLang?: string | null,
  navigatorLang?: string | null,
): SupportedFormLocale {
  for (const candidate of [queryLang, navigatorLang]) {
    if (!candidate) continue;
    const lower = candidate.trim().toLowerCase();
    const two = lower.slice(0, 2);
    if (two in STRINGS) return two as SupportedFormLocale;
    if (lower.startsWith('fil') || lower.includes('tagalog')) return 'tl';
  }
  return 'en';
}

export function getFormUiStrings(locale: SupportedFormLocale): FormUiStrings {
  return STRINGS[locale] ?? STRINGS.en;
}

/** Decode `#prefill=<base64url>` from URL hash into safe editable form answers. */
export function decodeHashPrefill(hash: string): Record<string, string | string[]> {
  if (!hash) return {};
  const cleaned = hash.replace(/^#/, '');
  const params = new URLSearchParams(cleaned);
  const raw = params.get('prefill');
  if (!raw) return {};
  try {
    const padded = raw.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const bin = atob(padded + '='.repeat(padLen));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
    const out: Record<string, string | string[]> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string') out[k] = v.slice(0, 500);
      else if (Array.isArray(v)) {
        out[k] = v.filter((x): x is string => typeof x === 'string').slice(0, 20);
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function inferFieldAutoComplete(
  type: FormFieldType,
  key: string,
  label: string,
): { autoComplete?: string; inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'] } {
  if (type === 'email') return { autoComplete: 'email', inputMode: 'email' };
  if (type === 'phone') return { autoComplete: 'tel', inputMode: 'tel' };
  if (type === 'number') return { inputMode: 'decimal' };
  const combined = `${key} ${label}`.toLowerCase();
  if (/\b(?:full[\s_]*name|your[\s_]*name|nombre|姓名)\b/.test(combined)) {
    return { autoComplete: 'name' };
  }
  if (/\b(?:first[\s_]*name)\b/.test(combined)) return { autoComplete: 'given-name' };
  if (/\b(?:last[\s_]*name)\b/.test(combined)) return { autoComplete: 'family-name' };
  if (/\b(?:zip|postal)\b/.test(combined))
    return { autoComplete: 'postal-code', inputMode: 'numeric' };
  return {};
}

export function buildFormInviteLinks(params: {
  formId: string;
  formTitle: string;
  nonprofitId: string;
  locale: SupportedFormLocale;
  origin?: string;
}): { imessageHref: string; shareFormUrl: string; volunteerUrl: string } {
  const base = (
    params.origin ??
    (typeof window !== 'undefined' ? window.location.origin : 'https://www.mindlight.studio')
  ).replace(/\/+$/, '');
  const shareFormUrl = `${base}/f/${encodeURIComponent(params.formId)}?lang=${params.locale}`;
  const volunteerUrl = `${base}/volunteer/${encodeURIComponent(params.nonprofitId)}?lang=${params.locale}`;
  const handle = DEFAULT_PHIL_IMESSAGE_HANDLE;
  const starterBody = encodeURIComponent(`Hi Phil, help me with "${params.formTitle}"`);
  return {
    imessageHref: `imessage:${handle}?body=${starterBody}`,
    shareFormUrl,
    volunteerUrl,
  };
}
