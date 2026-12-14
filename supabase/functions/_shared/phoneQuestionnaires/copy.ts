/**
 * Multilingual 7-locale copy and invite-link builders for phone questionnaires (Edge / Deno).
 * Strict TypeScript. Zero `any`. Zero em dashes.
 */

import { DEFAULT_PHOTON_LINE } from '../philNotify/photonOutbound.ts';
import {
  QUESTIONNAIRE_LOCALES,
  type QuestionnaireDescriptorV1,
  type QuestionnaireField,
  type QuestionnaireLocale,
} from './types.ts';

export const CANONICAL_FORM_ORIGIN = 'https://www.mindlight.studio';

interface LocaleBundle {
  readonly introPrefix: (org: string, title: string, name: string | null) => string;
  readonly questionCounter: (idx: number, total: number) => string;
  readonly optionalTag: string;
  readonly optionsHint: (opts: string) => string;
  readonly yesNoHint: string;
  readonly skipOrBackHint: (canSkip: boolean, canBack: boolean) => string;
  readonly invalidChoice: (opts: string) => string;
  readonly invalidEmail: string;
  readonly invalidNumber: string;
  readonly requiredFieldHint: string;
  readonly reviewHeader: (org: string) => string;
  readonly reviewFooter: string;
  readonly savedHeader: (org: string, customMsg?: string) => string;
  readonly householdHint: string;
  readonly householdStarted: (memberNum: number) => string;
  readonly cancelledText: (org: string) => string;
  readonly inviteFooter: (formUrl: string, shortCode: string, line: string) => string;
}

const BUNDLES: Readonly<Record<QuestionnaireLocale, LocaleBundle>> = {
  en: {
    introPrefix: (org, title, name) => `${name ? `Hi ${name}! ` : ''}${org} · ${title}`,
    questionCounter: (i, n) => `(${i}/${n})`,
    optionalTag: ' (optional, reply SKIP to pass)',
    optionsHint: (opts) => `Reply with: ${opts}`,
    yesNoHint: 'Reply YES or NO.',
    skipOrBackHint: (s, b) =>
      [s ? 'SKIP to pass' : '', b ? 'BACK to edit previous' : ''].filter(Boolean).join(' · '),
    invalidChoice: (opts) => `Please pick one of these options: ${opts}`,
    invalidEmail: 'Please reply with a valid email address (for example name@example.org).',
    invalidNumber: 'Please reply with a number (for example 2 or 25).',
    requiredFieldHint: 'This question is required before we can finish. Reply CANCEL to stop.',
    reviewHeader: (org) => `Please review your answers for ${org} before I save:`,
    reviewFooter: 'Reply YES (or tap 👍) to confirm and save, or BACK to edit.',
    savedHeader: (org, custom) =>
      custom || `Saved! Thank you for updating your record with ${org}.`,
    householdHint: 'Need to add answers for another family member on this phone? Reply ADD.',
    householdStarted: (n) => `Starting entry #${n} for your household member.`,
    cancelledText: (org) => `No problem, closed this questionnaire for ${org}. Nothing was saved.`,
    inviteFooter: (url, code, line) =>
      `Share or fill in any language:\nWeb form: ${url}\nText "JOIN ${code}" or send a voice note to ${line}`,
  },
  es: {
    introPrefix: (org, title, name) => `${name ? `¡Hola ${name}! ` : ''}${org} · ${title}`,
    questionCounter: (i, n) => `(${i}/${n})`,
    optionalTag: ' (opcional, responde OMITIR para saltar)',
    optionsHint: (opts) => `Responde con: ${opts}`,
    yesNoHint: 'Responde SÍ o NO.',
    skipOrBackHint: (s, b) =>
      [s ? 'OMITIR para saltar' : '', b ? 'ATRÁS para cambiar' : ''].filter(Boolean).join(' · '),
    invalidChoice: (opts) => `Elige una de estas opciones: ${opts}`,
    invalidEmail: 'Responde con un correo válido (ejemplo nombre@dominio.org).',
    invalidNumber: 'Responde con un número válido.',
    requiredFieldHint: 'Esta pregunta es obligatoria. Responde CANCELAR para salir.',
    reviewHeader: (org) => `Revisa tus respuestas para ${org} antes de guardar:`,
    reviewFooter: 'Responde SÍ (o 👍) para confirmar y guardar, o ATRÁS para cambiar.',
    savedHeader: (org, custom) =>
      custom || `¡Guardado! Gracias por actualizar tu registro con ${org}.`,
    householdHint: '¿Quieres registrar a otro familiar desde este teléfono? Responde AGREGAR.',
    householdStarted: (n) => `Iniciando registro #${n} para tu familiar.`,
    cancelledText: (org) => `Entendido, cerramos el cuestionario de ${org}. No se guardó nada.`,
    inviteFooter: (url, code, line) =>
      `Comparte en cualquier idioma (voz o texto):\nFormulario: ${url}\nEnvía "JOIN ${code}" o nota de voz al ${line}`,
  },
  zh: {
    introPrefix: (org, title, name) => `${name ? `${name} 您好！` : ''}${org} · ${title}`,
    questionCounter: (i, n) => `(${i}/${n})`,
    optionalTag: '（选填，回复“跳过”可略过）',
    optionsHint: (opts) => `请回复：${opts}`,
    yesNoHint: '请回复“是”或“否”。',
    skipOrBackHint: (s, b) =>
      [s ? '回复“跳过”略过' : '', b ? '回复“返回”修改上一题' : ''].filter(Boolean).join(' · '),
    invalidChoice: (opts) => `请从以下选项中选择：${opts}`,
    invalidEmail: '请输入有效的电子邮箱地址。',
    invalidNumber: '请输入有效的数字。',
    requiredFieldHint: '此题为必填项。如需退出请回复“取消”。',
    reviewHeader: (org) => `保存至 ${org} 前请确认您的回答：`,
    reviewFooter: '请回复“确认”（或点 👍）保存，或回复“返回”修改。',
    savedHeader: (org, custom) => custom || `已保存！感谢您提交 ${org} 登记信息。`,
    householdHint: '如需用此手机为同行家人登记，请回复“添加”。',
    householdStarted: (n) => `正在开始第 ${n} 位家庭成员登记。`,
    cancelledText: (org) => `好的，已关闭 ${org} 问卷，未保存任何内容。`,
    inviteFooter: (url, code, line) =>
      `多语言邀请链接（支持语音或短信）：\n表单: ${url}\n发送 "JOIN ${code}" 或语音至 ${line}`,
  },
  tl: {
    introPrefix: (org, title, name) => `${name ? `Kumusta ${name}! ` : ''}${org} · ${title}`,
    questionCounter: (i, n) => `(${i}/${n})`,
    optionalTag: ' (opsyonal, mag-reply ng SKIP)',
    optionsHint: (opts) => `Mag-reply ng: ${opts}`,
    yesNoHint: 'Mag-reply ng OO o HINDI.',
    skipOrBackHint: (s, b) =>
      [s ? 'SKIP para laktawan' : '', b ? 'BALIK para baguhin' : ''].filter(Boolean).join(' · '),
    invalidChoice: (opts) => `Pumili sa mga opsyon na ito: ${opts}`,
    invalidEmail: 'Mag-reply gamit ang tamang email address.',
    invalidNumber: 'Mag-reply gamit ang numero.',
    requiredFieldHint: 'Kailangan ang sagot dito. Mag-reply ng CANCEL para huminto.',
    reviewHeader: (org) => `Pakisuri ang mga sagot mo para sa ${org} bago i-save:`,
    reviewFooter: 'Mag-reply ng OO (o 👍) para i-save, o BALIK para baguhin.',
    savedHeader: (org, custom) => custom || `Na-save na! Salamat sa pagsagot para sa ${org}.`,
    householdHint: 'May kasama pang kapamilya? Mag-reply ng ADD para magdagdag.',
    householdStarted: (n) => `Sinisimulan ang sagot #${n} para sa kapamilya mo.`,
    cancelledText: (org) => `Sige, isinara na ang questionnaire ng ${org}. Walang na-save.`,
    inviteFooter: (url, code, line) =>
      `Ibahagi sa kahit anong wika:\nForm: ${url}\nMag-text ng "JOIN ${code}" o voice note sa ${line}`,
  },
  vi: {
    introPrefix: (org, title, name) => `${name ? `Xin chào ${name}! ` : ''}${org} · ${title}`,
    questionCounter: (i, n) => `(${i}/${n})`,
    optionalTag: ' (tùy chọn, nhắn SKIP để bỏ qua)',
    optionsHint: (opts) => `Trả lời: ${opts}`,
    yesNoHint: 'Trả lời CÓ hoặc KHÔNG.',
    skipOrBackHint: (s, b) =>
      [s ? 'SKIP bỏ qua' : '', b ? 'BACK sửa lại' : ''].filter(Boolean).join(' · '),
    invalidChoice: (opts) => `Vui lòng chọn một trong: ${opts}`,
    invalidEmail: 'Vui lòng nhập địa chỉ email hợp lệ.',
    invalidNumber: 'Vui lòng nhập một con số.',
    requiredFieldHint: 'Câu hỏi này là bắt buộc. Nhắn CANCEL để dừng.',
    reviewHeader: (org) => `Vui lòng kiểm tra câu trả lời cho ${org} trước khi lưu:`,
    reviewFooter: 'Nhắn CÓ (hoặc 👍) để xác nhận lưu, hoặc BACK để sửa.',
    savedHeader: (org, custom) => custom || `Đã lưu! Cảm ơn bạn đã cập nhật thông tin với ${org}.`,
    householdHint: 'Cần đăng ký thêm cho người thân? Nhắn ADD.',
    householdStarted: (n) => `Bắt đầu đăng ký #${n} cho người thân của bạn.`,
    cancelledText: (org) => `Đã đóng bảng câu hỏi của ${org}. Chưa lưu thông tin nào.`,
    inviteFooter: (url, code, line) =>
      `Chia sẻ đa ngôn ngữ:\nBiểu mẫu: ${url}\nNhắn "JOIN ${code}" hoặc gửi tin nhắn thoại tới ${line}`,
  },
  ko: {
    introPrefix: (org, title, name) => `${name ? `안녕하세요 ${name}님! ` : ''}${org} · ${title}`,
    questionCounter: (i, n) => `(${i}/${n})`,
    optionalTag: ' (선택사항, SKIP 입력 시 건너뜀)',
    optionsHint: (opts) => `선택 답변: ${opts}`,
    yesNoHint: '네 또는 아니오로 답해주세요.',
    skipOrBackHint: (s, b) =>
      [s ? 'SKIP 건너뛰기' : '', b ? 'BACK 이전 수정' : ''].filter(Boolean).join(' · '),
    invalidChoice: (opts) => `다음 보기 중 하나를 선택해주세요: ${opts}`,
    invalidEmail: '유효한 이메일 주소를 입력해주세요.',
    invalidNumber: '숫자로 답해주세요.',
    requiredFieldHint: '필수 질문입니다. 중단하려면 CANCEL을 입력하세요.',
    reviewHeader: (org) => `${org}에 저장하기 전 답변을 확인해주세요:`,
    reviewFooter: '네 (또는 👍) 입력 시 저장되며, 수정하려면 BACK을 입력하세요.',
    savedHeader: (org, custom) => custom || `저장 완료! ${org} 설문에 응답해주셔서 감사합니다.`,
    householdHint: '가족 구성원을 추가 등록하려면 ADD를 입력하세요.',
    householdStarted: (n) => `가족 구성원 #${n} 등록을 시작합니다.`,
    cancelledText: (org) => `${org} 설문을 종료했습니다. 저장된 내용은 없습니다.`,
    inviteFooter: (url, code, line) =>
      `다국어 초대 링크:\n설문지: ${url}\n${line} 번호로 "JOIN ${code}" 또는 음성 메시지 전송`,
  },
  ar: {
    introPrefix: (org, title, name) => `${name ? `مرحباً ${name}! ` : ''}${org} · ${title}`,
    questionCounter: (i, n) => `(${i}/${n})`,
    optionalTag: ' (اختياري، أرسل SKIP للتخطي)',
    optionsHint: (opts) => `أجب بـ: ${opts}`,
    yesNoHint: 'أجب بنعم أو لا.',
    skipOrBackHint: (s, b) =>
      [s ? 'SKIP للتخطي' : '', b ? 'BACK للتعديل' : ''].filter(Boolean).join(' · '),
    invalidChoice: (opts) => `يرجى اختيار أحد الخيارات التالية: ${opts}`,
    invalidEmail: 'يرجى إدخال بريد إلكتروني صحيح.',
    invalidNumber: 'يرجى الرد برقم صحيح.',
    requiredFieldHint: 'هذا السؤال مطلوب. أرسل CANCEL للإلغاء.',
    reviewHeader: (org) => `يرجى مراجعة إجاباتك لـ ${org} قبل الحفظ:`,
    reviewFooter: 'أرسل نعم (أو 👍) للتأكيد والحفظ، أو BACK للتعديل.',
    savedHeader: (org, custom) => custom || `تم الحفظ! شكراً لتحديث بياناتك مع ${org}.`,
    householdHint: 'لإضافة إجابات لفرد آخر من العائلة، أرسل ADD.',
    householdStarted: (n) => `بدء التسجيل رقم #${n} لفرد العائلة.`,
    cancelledText: (org) => `تم إغلاق استبيان ${org} دون حفظ أي بيانات.`,
    inviteFooter: (url, code, line) =>
      `شارك بأي لغة (صوت أو نص):\nالنموذج: ${url}\nأرسل "JOIN ${code}" أو رسالة صوتية إلى ${line}`,
  },
};

export function normalizeQuestionnaireLocale(
  raw: string | null | undefined,
  fallback: QuestionnaireLocale = 'en',
): QuestionnaireLocale {
  const base = String(raw ?? '')
    .trim()
    .toLowerCase()
    .split(/[-_]/)[0];
  return (QUESTIONNAIRE_LOCALES as readonly string[]).includes(base)
    ? (base as QuestionnaireLocale)
    : fallback;
}

/** Auto-detect script or clear language signal when respondent answers in their native tongue. */
export function detectQuestionnaireLocaleFromText(
  text: string,
  fallback: QuestionnaireLocale,
): QuestionnaireLocale {
  const s = text.trim();
  if (!s) return fallback;
  if (/[\u4e00-\u9fff]/.test(s)) return 'zh';
  if (/[\uac00-\ud7af]/.test(s)) return 'ko';
  if (/[\u0600-\u06ff]/.test(s)) return 'ar';
  if (/[ăâđêôơưĂÂĐÊÔƠƯ]|\b(xin chào|không|cảm ơn)\b/i.test(s)) return 'vi';
  if (/\b(kumusta|salamat|bawal|walang|oo|hindi|kahon)\b/i.test(s)) return 'tl';
  if (/[¡¿ñáéíóú]|\b(hola|ninguna|vegetariana|talla|camiseta|almuerzo|sí)\b/i.test(s)) return 'es';
  return fallback;
}

export function getLocaleBundle(locale: QuestionnaireLocale): LocaleBundle {
  return BUNDLES[locale] ?? BUNDLES.en;
}

export function buildCanonicalFormInviteUrl(formId: string, locale: QuestionnaireLocale): string {
  return `${CANONICAL_FORM_ORIGIN}/f/${encodeURIComponent(formId)}?lang=${encodeURIComponent(locale)}`;
}

export function formatDisplayPhoneLine(rawLine?: string | null): string {
  const cleaned = (rawLine ?? '').trim() || DEFAULT_PHOTON_LINE;
  const m = cleaned.match(/^\+1(\d{3})(\d{3})(\d{4})$/);
  return m ? `+1 (${m[1]}) ${m[2]}-${m[3]}` : cleaned;
}

export function renderQuestionPrompt(args: {
  locale: QuestionnaireLocale;
  nonprofitName: string;
  descriptor: QuestionnaireDescriptorV1;
  fieldIndex: number;
  respondentName?: string | null;
  includeIntro?: boolean;
  householdLabel?: string | null;
}): string {
  const bundle = getLocaleBundle(args.locale);
  const field = args.descriptor.fields[args.fieldIndex];
  if (!field) return '';
  const lines: string[] = [];
  if (args.includeIntro) {
    lines.push(
      bundle.introPrefix(args.nonprofitName, args.descriptor.title, args.respondentName ?? null),
    );
  }
  const counter = bundle.questionCounter(args.fieldIndex + 1, args.descriptor.fields.length);
  const optSuffix = field.required ? '' : bundle.optionalTag;
  const hhPrefix = args.householdLabel ? `[${args.householdLabel}] ` : '';
  lines.push(`${counter} ${hhPrefix}${field.label}${optSuffix}`);
  if (field.helpText) lines.push(field.helpText);
  if (field.type === 'single_select' && field.options?.length) {
    lines.push(bundle.optionsHint(field.options.map((o) => o.label).join(', ')));
  } else if (field.type === 'yes_no') {
    lines.push(bundle.yesNoHint);
  }
  const nav = bundle.skipOrBackHint(!field.required, args.fieldIndex > 0);
  if (nav && args.fieldIndex > 0) lines.push(nav);
  return lines.join('\n');
}

export function renderReviewSummary(args: {
  locale: QuestionnaireLocale;
  nonprofitName: string;
  fields: readonly QuestionnaireField[];
  answers: Readonly<Record<string, string | number | boolean>>;
}): string {
  const bundle = getLocaleBundle(args.locale);
  const bullets = args.fields.map((field) => {
    const raw = args.answers[field.id];
    let display = raw === undefined || raw === '' ? '-' : String(raw);
    if (typeof raw === 'boolean') display = raw ? 'Yes' : 'No';
    if (field.options?.length && typeof raw === 'string') {
      const matched = field.options.find((o) => o.value === raw);
      if (matched) display = matched.label;
    }
    return `• ${field.label}: ${display}`;
  });
  return [bundle.reviewHeader(args.nonprofitName), ...bullets, bundle.reviewFooter].join('\n');
}

export function renderSavedReceipt(args: {
  locale: QuestionnaireLocale;
  nonprofitName: string;
  formId: string;
  shortCode: string;
  confirmationMessage?: string;
  linePhone?: string | null;
}): string[] {
  const bundle = getLocaleBundle(args.locale);
  const formUrl = buildCanonicalFormInviteUrl(args.formId, args.locale);
  const line = formatDisplayPhoneLine(args.linePhone);
  return [
    `${bundle.savedHeader(args.nonprofitName, args.confirmationMessage)}\n${bundle.householdHint}`,
    bundle.inviteFooter(formUrl, args.shortCode, line),
  ];
}
