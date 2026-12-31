import {
  AppointmentStatus,
  CheckInMood,
  MHLanguage,
  ResourceCategory,
  SupportRequestStatus,
  SupportTopicCategory,
} from '@/lib/mental-health/types';

export const MH_COPY = {
  ar: {
    brandTitle: 'مساعد الدعم النفسي — CampusX',
    tagline: 'مساحة آمنة وهادئة لكل طالب',
    subtitle:
      'مساحة سرّية للدعم العاطفي الأولي، تخفيف ضغط الدراسة والامتحانات، والتواصل المباشر مع وحدة الإرشاد الجامعي.',
    disclaimerShort:
      'مساعد دعم غير سريري — لا يقدّم تشخيصاً طبياً أو أدوية ولا يغني عن المختص. للطوارئ الفورية في الأردن اتصل على 911.',
    tabs: {
      overview: 'الرئيسية',
      resources: 'مكتبة العافية',
      support: 'التواصل مع مرشد',
      privacy: 'الخصوصية',
    },
    hero: {
      eyebrow: 'دعم نفسي طلابي سرّي ومشفّر',
      title: 'مساحتك الهادئة لتتكلم براحتك بدون أي حكم',
      description:
        'سواء كنت مضغوطاً من الامتحانات، تشعر بالإرهاق الدراسي، أو تحتاج فقط لمن يسمعك ويرتّب أفكارك — مساعد CampusX متاح لك بالعربية والإنجليزية في محادثة مشفّرة بالكامل.',
      primaryCta: 'ابدأ محادثة خاصة الآن',
      secondaryCta: 'طلب تواصل مع مرشد الجامعة',
      emergencyCta: 'مساعدة عاجلة 911',
    },
    howItHelps: {
      title: 'كيف نساعدك في هذه المساحة؟',
      items: [
        {
          title: 'دعم فوري وهادئ',
          desc: 'تحدث براحتك باللهجة الأردنية أو العربية أو الإنجليزية واحصل على استماع متفهّم وخطوات عملية للتهدئة.',
        },
        {
          title: 'خصوصية وتشفير كامل',
          desc: 'محادثاتك مشفّرة بالكامل ومعزولة عن الإدارة العادية ولا تُشارك مع أي جهة إلا بقرارك الصريح.',
        },
        {
          title: 'جسر آمن نحو الإرشاد الجامعي',
          desc: 'عندما تحتاج دعماً مختصاً، يمكنك إرسال طلب سرّي لوحدة الإرشاد وتحديد الوقت وطريقة التواصل المناسبة لك.',
        },
      ],
    },
    checkIn: {
      title: 'كيف تشعر اليوم؟',
      subtitle: 'تسجيل اختياري تماماً لمتابعة حالتك — غير تشخيصي ولا يُشارك تلقائياً.',
      notePlaceholder: 'ملاحظة قصيرة لنفسك (اختياري)...',
      saveBtn: 'حفظ حالتي اليوم',
      savedToast: 'تم حفظ تسجيلك اليومي بنجاح.',
    },
    chat: {
      title: 'محادثة الدعم النفسي',
      subtitle: 'خاصة ومشفّرة بالكامل · بالعربية والإنجليزية',
      backLabel: 'العودة للدعم النفسي',
      welcomeTitle: 'أهلاً بك — هذه مساحتك الآمنة',
      welcomeBody:
        'يمكنك الكتابة براحتك وبالأسلوب الذي يريحك دون أي ضغط أو حكم. أنا مساعد الدعم النفسي في CampusX، هنا لأسمعك وأساعدك على تهدئة التوتر وترتيب أفكارك أو توصيلك بمرشد جامعي مختص عند الحاجة.',
      thinking: 'جاري قراءة رسالتك وكتابة الرد...',
      placeholder: 'اكتب ما يدور في بالك هنا... (Enter للإرسال، Shift+Enter لسطر جديد)',
      send: 'إرسال',
      newConversation: 'محادثة جديدة',
      starterPromptsTitle: 'أو ابدأ بأحد هذه المواضيع:',
      starterPrompts: [
        'مضغوط كثير من الامتحانات ومش عارف من وين أبدأ',
        'أشعر بإرهاق دراسي وفقدان شغف هذه الفترة',
        'عندي قلق وتوتر وأحتاج تمرين تهدئة سريع الآن',
        'كيف أقدر أتواصل مع مرشد الجامعة بسرية تامة؟',
      ],
      referralBannerTitle: 'لست مضطراً لمواجهة كل شيء وحدك',
      referralBannerBody:
        'إذا كان الضغط مستمراً أو ثقيلاً عليك، فالتحدث مع مرشد جامعي مختص خطوة آمنة ومفيدة. لا تُشارك محادثتك تلقائياً أبداً — أنت وحدك تقرر ما تشاركه.',
      referralBannerBtn: 'طلب تواصل مع مرشد الجامعة',
      crisisBannerTitle: 'سلامتك هي الأولوية الأولى الآن',
      crisisBannerBody:
        'إذا كنت في خطر فوري داخل الأردن اتصل فوراً على 911، أو تواصل الآن مع شخص قريب تثق به. كما يمكنك إرسال طلب متابعة عاجل لوحدة الإرشاد الجامعي.',
      crisisCallBtn: 'اتصل بالطوارئ 911',
      crisisRequestBtn: 'طلب تواصل عاجل مع الإرشاد',
      retryBtn: 'إعادة المحاولة',
      retryHint: 'تم حفظ رسالتك في خانة الكتابة — يمكنك إعادة المحاولة أو التواصل مع مرشد الجامعة.',
      youLabel: 'أنت',
      assistantLabel: 'مساعد الدعم النفسي',
    },
    consent: {
      title: 'قبل البدء — خصوصيتك وحدود الدعم',
      subtitle: 'يهمنا أن تكون مطمئناً وعلى علم كامل بكيفية عمل هذه المساحة الآمنة.',
      points: [
        'مساعد CampusX يقدّم دعماً نفسيا أولياً وتمارين تهدئة فقط — وهو ليس طبيباً أو معالجاً نفسياً ولا يقدّم تشخيصاً أو أدوية.',
        'محادثاتك مشفّرة بالكامل (AES-256-GCM) ولا يمكن لإدارة الجامعة العادية أو أي طالب آخر الاطلاع عليها.',
        'محادثاتك لا تُرسل إلى المرشدين تلقائياً أبداً — أنت وحدك تختار ما تشاركه عند تقديم طلب دعم.',
        'في حالات الخطر الفوري داخل الأردن، هذا النظام ليس بديلاً عن الطوارئ (911) ولا يعمل كمراقبة سريرية على مدار الساعة.',
        'هذه المحادثة مخصصة حصرياً للدعم النفسي والعاطفي فقط: يُمنع إرسال محتوى غير لائق أو مسيء أو استخدامها لمواضيع خارج الصحة النفسية، وقد يؤدي الإخلال بذلك إلى إيقاف وحظر حسابك.',
      ],
      checkScope:
        'أفهم أن هذا المساعد للدعم الأولي غير السريري ولا يغني عن الطوارئ أو الرعاية الطبية المختصة.',
      checkPrivacy: 'أوافق على معالجة رسائلي بشكل مشفّر وخاص لتقديم الدعم داخل هذه المساحة.',
      checkPurposeOnly:
        'أتعهد بعدم استخدام هذه المحادثة لغير غرضها المخصص للدعم النفسي، وبعدم إرسال أي محتوى غير لائق أو مسيء، وأفهم أن مخالفة ذلك قد تؤدي إلى إيقاف وحظر حسابي.',
      checkMemory:
        'اختياري: السماح بحفظ ملخصات مساعدة لتحسين الاستمرارية (يمكنني إيقافها أو حذفها في أي وقت).',
      acceptBtn: 'أوافق وأريد الدخول للمساحة الآمنة',
    },
    support: {
      title: 'التواصل مع مرشد الجامعة',
      subtitle: 'أنت تتحكم بالكامل فيما تشاركه. لا يتم إرفاق سجل محادثاتك الخاصة تلقائياً أبداً.',
      topicLabel: 'موضوع الدعم',
      urgencyLabel: 'درجة الأولوية',
      methodLabel: 'طريقة التواصل المفضلة',
      timeLabel: 'الوقت المناسب لك (توقيت عمّان)',
      messageLabel: 'اكتب باختصار كيف يمكن للمرشد مساعدتك',
      messagePlaceholder:
        'مثال: أشعر بضغط شديد قبل الامتحانات وأرغب بجلسة إرشادية قصيرة هذا الأسبوع...',
      shareSummaryToggle: 'اختياري: إرفاق ملخص قصير أكتبه وأراجعه بنفسي',
      summaryLabel: 'الملخص المختار للمشاركة (أنت تتحكم بنصه)',
      summaryPlaceholder: 'اكتب أو عدّل الملخص الذي توافق على مشاركته مع المرشد...',
      consentContactLabel:
        'أوافق على مشاركة بيانات تواصلي الجامعية مع وحدة الإرشاد فقط للتواصل بخصوص هذا الطلب.',
      submitBtn: 'إرسال طلب الدعم بسرية',
      submitting: 'جاري إرسال الطلب...',
      successMsg: 'تم استلام طلبك بسرية تامة. سيقوم مرشد الجامعة بمراجعته والتواصل معك.',
      myRequestsTitle: 'طلبات الدعم الخاصة بي',
      myAppointmentsTitle: 'مواعيدي المجدولة',
      noRequests: 'لم تقم بتقديم أي طلب دعم بعد.',
      noAppointments: 'لا توجد مواعيد مجدولة حالياً.',
    },
    privacy: {
      title: 'خصوصيتك والتحكم ببياناتك',
      subtitle: 'أنت تملك كامل القرار حول بياناتك وموافقتك في أي لحظة.',
      encryptionTitle: 'التشفير والعزل الكامل',
      encryptionDesc:
        'تُحفظ رسائلك مشفّرة باستخدام AES-256-GCM. كما أن نظام الإرشاد معزول تماماً عن لوحة الإدارة العادية ولا يملك أي إداري صلاحية قراءة محادثاتك.',
      aiPrivacyTitle: 'خصوصية الذكاء الاصطناعي',
      aiPrivacyDesc:
        'لا يُرسل اسمك أو رقمك الجامعي أو بريدك الإلكتروني إلى النموذج، ويتم تعطيل التخزين الدائم على خوادم الذكاء الاصطناعي (store: false).',
      deleteAllBtn: 'حذف جميع بيانات محادثاتي نهائياً',
      withdrawBtn: 'سحب الموافقة وإيقاف المساعد',
      confirmDeleteAll:
        'هل أنت متأكد من حذف جميع بيانات محادثاتك المشفّرة نهائياً؟ لا يمكن التراجع عن هذا الإجراء.',
      confirmWithdraw: 'سيتم سحب موافقتك الحالية وإغلاق الوصول للمساعد حتى توافق مجدداً. هل ترغب بالمتابعة؟',
    },
  },
  en: {
    brandTitle: 'CampusX Mental Health Assistant',
    tagline: 'A Calm & Safe Space for Every Student',
    subtitle:
      'Confidential initial emotional support, study stress relief, grounding guides, and direct university counseling access.',
    disclaimerShort:
      'Non-clinical emotional support assistant — does not diagnose, prescribe medication, or replace licensed care. For immediate danger in Jordan, call 911.',
    tabs: {
      overview: 'Overview',
      resources: 'Wellness Library',
      support: 'Counselor Support',
      privacy: 'Privacy',
    },
    hero: {
      eyebrow: 'Confidential & Encrypted Student Wellbeing',
      title: 'A quiet, judgment-free space to share what is on your mind',
      description:
        'Whether exams feel overwhelming, burnout is building up, or you simply need a calm moment to organize your thoughts — talk naturally in Arabic or English inside a private, encrypted chat.',
      primaryCta: 'Start Private Chat',
      secondaryCta: 'Request a University Counselor',
      emergencyCta: 'Urgent Help · 911',
    },
    howItHelps: {
      title: 'How this space supports you',
      items: [
        {
          title: 'Calm, Judgment-Free Support',
          desc: 'Express yourself naturally in Arabic or English for empathetic listening and practical grounding steps.',
        },
        {
          title: 'Encrypted & Strictly Isolated',
          desc: 'Messages are encrypted at rest and completely isolated from general campus administrators.',
        },
        {
          title: 'Direct Path to University Counselors',
          desc: 'Submit a confidential counseling request anytime while choosing exactly what details to share.',
        },
      ],
    },
    checkIn: {
      title: 'How are you feeling today?',
      subtitle: 'Completely optional personal check-in — non-diagnostic and never shared automatically.',
      notePlaceholder: 'Optional brief note for yourself...',
      saveBtn: 'Save Check-In',
      savedToast: 'Daily check-in saved.',
    },
    chat: {
      title: 'Mental Health Chat',
      subtitle: 'Private & Encrypted · Arabic and English',
      backLabel: 'Back to Mental Health',
      welcomeTitle: 'Welcome — this is your safe space',
      welcomeBody:
        'Share whatever is weighing on you at your own pace, without judgment. I am the CampusX non-clinical wellbeing assistant here to listen, offer practical grounding exercises, and connect you with university counselors whenever you need.',
      thinking: 'Reading thoughtfully and responding...',
      placeholder: 'Write what is on your mind... (Enter to send, Shift+Enter for new line)',
      send: 'Send',
      newConversation: 'New Chat',
      starterPromptsTitle: 'Or start with one of these topics:',
      starterPrompts: [
        'I feel overwhelmed by upcoming exams and do not know where to start',
        'I am experiencing academic burnout and losing motivation',
        'I feel anxious right now and would like a quick grounding exercise',
        'How can I confidentially connect with a university counselor?',
      ],
      referralBannerTitle: 'You do not have to carry everything alone',
      referralBannerBody:
        'If stress feels heavy or ongoing, speaking with a university counselor is a safe and supportive step. Your private chat is never shared automatically — you choose what to include.',
      referralBannerBtn: 'Request University Counseling',
      crisisBannerTitle: 'Your safety comes first right now',
      crisisBannerBody:
        'If you are in immediate danger in Jordan, please call 911 immediately or reach a trusted person near you. You can also submit an urgent follow-up request to university counseling.',
      crisisCallBtn: 'Call Emergency 911',
      crisisRequestBtn: 'Request Urgent Counselor Outreach',
      retryBtn: 'Retry',
      retryHint: 'Your message was preserved — you can retry or contact a university counselor.',
      youLabel: 'You',
      assistantLabel: 'Wellbeing Assistant',
    },
    consent: {
      title: 'Before we begin — privacy & support boundaries',
      subtitle: 'We want you to feel informed and fully in control of how this space works.',
      points: [
        'CampusX Mental Health Assistant provides non-clinical emotional support and grounding tips only — it does not diagnose conditions or prescribe medication.',
        'Your private messages are encrypted at rest (AES-256-GCM) and strictly isolated from regular CampusX administrators and other students.',
        'Private chats are NEVER sent to counselors automatically — you explicitly choose what to share if you submit a support request.',
        'This system is not a 24/7 clinical monitoring service. In any immediate emergency in Jordan, call 911 right away.',
        'This space is strictly for mental health and emotional wellbeing: inappropriate/abusive content or using the chat for unrelated non-mental-health topics is prohibited and may lead to account suspension or permanent ban.',
      ],
      checkScope:
        'I understand this assistant offers non-clinical support only and does not replace medical care or emergency services.',
      checkPrivacy:
        'I consent to private, encrypted processing of my messages inside this wellbeing space.',
      checkPurposeOnly:
        'I agree NOT to use this chat for anything outside mental health support and NOT to send inappropriate or offensive content, understanding that violations may result in account suspension or ban.',
      checkMemory:
        'Optional: Allow encrypted summaries to improve continuity (I can disable or delete them anytime).',
      acceptBtn: 'I Agree — Enter Safe Space',
    },
    support: {
      title: 'Connect with a University Counselor',
      subtitle: 'You control every detail you share. Full AI chat logs are never attached automatically.',
      topicLabel: 'Support Topic',
      urgencyLabel: 'Priority Level',
      methodLabel: 'Preferred Contact Method',
      timeLabel: 'Preferred Time Window (Asia/Amman)',
      messageLabel: 'Briefly share how a counselor can support you',
      messagePlaceholder:
        'Example: Exam pressure has been building up and I would like a brief counseling session this week...',
      shareSummaryToggle: 'Optional: Attach a short summary written and approved by me',
      summaryLabel: 'Approved Summary to Share (editable by you)',
      summaryPlaceholder:
        'Write or edit the short summary you approve sharing with the counselor...',
      consentContactLabel:
        'I consent to sharing my university contact details strictly with the counseling unit to follow up on this request.',
      submitBtn: 'Submit Confidential Request',
      submitting: 'Submitting request...',
      successMsg:
        'Your support request has been received confidentially. A counselor will review it and reach out.',
      myRequestsTitle: 'My Support Requests',
      myAppointmentsTitle: 'My Scheduled Appointments',
      noRequests: 'You have not submitted any support requests yet.',
      noAppointments: 'No scheduled appointments yet.',
    },
    privacy: {
      title: 'Your Privacy & Data Controls',
      subtitle: 'You remain in full control of your data and consent at all times.',
      encryptionTitle: 'Encryption & Role Isolation',
      encryptionDesc:
        'Messages are encrypted at rest with AES-256-GCM. The counselor portal is strictly separated from standard CampusX admin accounts so ordinary admins can never access private chats.',
      aiPrivacyTitle: 'AI De-identification',
      aiPrivacyDesc:
        'No student name, university ID, or email is ever sent to Gemini, and server-side storage retention is disabled on every AI request (store: false).',
      deleteAllBtn: 'Permanently Delete All My Chat Data',
      withdrawBtn: 'Withdraw Consent',
      confirmDeleteAll:
        'Permanently delete all your encrypted chat data? This cannot be undone.',
      confirmWithdraw: 'Your current consent will be withdrawn. Would you like to proceed?',
    },
  },
} as const;

export const MOOD_LABELS: Record<CheckInMood, { ar: string; en: string }> = {
  calm: { ar: 'هادي ومرتاح', en: 'Calm' },
  hopeful: { ar: 'متفائل', en: 'Hopeful' },
  tired: { ar: 'متعب قليلاً', en: 'Tired' },
  stressed: { ar: 'مضغوط', en: 'Stressed' },
  anxious: { ar: 'قلقان', en: 'Anxious' },
  overwhelmed: { ar: 'مثقل بالأفكار', en: 'Overwhelmed' },
  low: { ar: 'مزاجي منخفض', en: 'Low' },
};

export const TOPIC_LABELS: Record<SupportTopicCategory, { ar: string; en: string }> = {
  academic_stress: { ar: 'ضغط دراسي', en: 'Academic Stress' },
  exam_anxiety: { ar: 'توتر الامتحانات', en: 'Exam Anxiety' },
  emotional_overwhelm: { ar: 'إرهاق عاطفي', en: 'Emotional Overwhelm' },
  burnout: { ar: 'احتراق وإرهاق دراسي', en: 'Academic Burnout' },
  loneliness_adjustment: { ar: 'الوحدة والتأقلم الجامعي', en: 'Loneliness & Adjustment' },
  sleep_routine: { ar: 'النوم والروتين اليومي', en: 'Sleep & Daily Routine' },
  personal_crisis_followup: { ar: 'متابعة حالة عاجلة', en: 'Urgent Follow-Up' },
  other: { ar: 'موضوع آخر', en: 'Other' },
};

export const RESOURCE_CATEGORY_LABELS: Record<ResourceCategory, { ar: string; en: string }> = {
  exam_stress: { ar: 'توتر الامتحانات', en: 'Exam Stress' },
  academic_burnout: { ar: 'الإرهاق الدراسي', en: 'Academic Burnout' },
  anxiety_breathing: { ar: 'القلق والتنفس', en: 'Anxiety & Grounding' },
  sleep_routine: { ar: 'النوم والروتين', en: 'Sleep & Routine' },
  loneliness_adjustment: { ar: 'الوحدة والتأقلم', en: 'Loneliness' },
  emotional_awareness: { ar: 'الوعي العاطفي', en: 'Self-Awareness' },
  asking_for_help: { ar: 'طلب المساعدة', en: 'Asking for Help' },
  university_counseling: { ar: 'الإرشاد الجامعي', en: 'Campus Counseling' },
};

export const REQUEST_STATUS_LABELS: Record<SupportRequestStatus, { ar: string; en: string }> = {
  pending_review: { ar: 'بانتظار المراجعة', en: 'Pending Review' },
  in_review: { ar: 'قيد المراجعة', en: 'In Review' },
  scheduled: { ar: 'تم تحديد موعد', en: 'Scheduled' },
  follow_up_active: { ar: 'متابعة نشطة', en: 'Follow-Up Active' },
  closed: { ar: 'مغلق', en: 'Closed' },
  cancelled_by_student: { ar: 'ملغي من الطالب', en: 'Cancelled by Student' },
};

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, { ar: string; en: string }> = {
  scheduled: { ar: 'مجدول', en: 'Scheduled' },
  rescheduled: { ar: 'أُعيد جدولته', en: 'Rescheduled' },
  completed: { ar: 'مكتمل', en: 'Completed' },
  cancelled: { ar: 'ملغي', en: 'Cancelled' },
  no_show: { ar: 'لم يحضر', en: 'No Show' },
};

export function formatAmmanDateTime(iso: string, lang: MHLanguage): string {
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-JO' : 'en-GB', {
      timeZone: 'Asia/Amman',
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}
