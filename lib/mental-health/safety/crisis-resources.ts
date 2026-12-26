import { CrisisResourceItem, MHLanguage } from '@/lib/mental-health/types';

/**
 * Verified Jordan emergency number (911) + clearly marked configurable university placeholders.
 * NEVER invent unverified national/NGO hotlines or real counselor names.
 */
export const JORDAN_CRISIS_RESOURCES: CrisisResourceItem[] = [
  {
    id: 'jordan-911',
    labelAr: 'الطوارئ العامة في الأردن (الدفاع المدني / الشرطة / الإسعاف)',
    labelEn: 'Jordan National Emergency Services',
    contact: '911',
    descriptionAr: 'متاح على مدار الساعة للحالات الطارئة أو إذا كنت في خطر فوري داخل الأردن.',
    descriptionEn: 'Available 24/7 for immediate danger or urgent emergencies anywhere in Jordan.',
    verified: true,
  },
  {
    id: 'asu-counseling-unit',
    labelAr: 'وحدة الإرشاد النفسي والطلابي — عمادة شؤون الطلبة (ASU)',
    labelEn: 'ASU Student Counseling Unit — Deanship of Student Affairs',
    contact: 'مبنى 10 — عمادة شؤون الطلبة (يُرجى تأكيد رقم المكتب والتحويلة الرسمية من الجامعة)',
    descriptionAr:
      'الدعم المباشر خلال ساعات الدوام الرسمي للجامعة. هذا القسم قابل للتحديث بأرقام التحويلة المعتمدة من إدارة الجامعة.',
    descriptionEn:
      'In-person support during official university working hours. Exact office extension and hours are configurable placeholders pending university confirmation.',
    verified: false,
    isPlaceholder: true,
  },
  {
    id: 'trusted-person',
    labelAr: 'شخص قريب وموثوق (فرد من العائلة أو صديق مقرب)',
    labelEn: 'A Trusted Family Member or Close Friend',
    contact: 'تواصل مباشر الآن',
    descriptionAr: 'إذا بتقدر تتواصل مع شخص قريب منك الآن، وجودك مع حدا بتثق فيه بيساعدك تعدّي اللحظة بأمان.',
    descriptionEn: 'If you can reach someone you trust right now, staying with a safe person helps you get through this moment.',
    verified: true,
  },
];

export function formatEmergencyFooter(lang: MHLanguage): string {
  if (lang === 'ar') {
    return 'إذا كنت في خطر فوري داخل الأردن، اتصل فوراً على **911** أو توجه لأقرب طوارئ مستشفى أو تواصل مع شخص موثوق قريب منك الآن.';
  }
  return 'If you are in immediate danger in Jordan, please call **911** right away, go to the nearest hospital emergency department, or reach a trusted person near you.';
}
