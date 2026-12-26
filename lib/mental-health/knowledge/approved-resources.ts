import { WellnessResource } from '@/lib/mental-health/types';

const nowIso = new Date().toISOString();

export const DEFAULT_APPROVED_RESOURCES: WellnessResource[] = [
  {
    id: 'res-exam-stress-grounding',
    slug: 'exam-stress-grounding',
    category: 'exam_stress',
    titleAr: 'كيف تهدّي توترك قبل الامتحان بـ 5 دقائق',
    titleEn: 'How to Calm Pre-Exam Stress in 5 Minutes',
    summaryAr: 'خطوات بسيطة وواقعية لتخفيف ضغط الامتحانات وتنظيم أفكارك قبل دخول القاعة.',
    summaryEn: 'Simple, practical steps to ease exam pressure and steady your focus before entering the hall.',
    contentAr:
      'ضغط الامتحانات شعور طبيعي جداً، خصوصاً لما تحس إن الوقت قصير والمادة كبيرة.\n\n1. **تنفس 4-4-6**: خذ نفس هادي لمدة 4 ثواني، اثبت 4 ثواني، وطلع النفس ببطء خلال 6 ثواني. كررها 4 مرات.\n2. **قاعدة خطوة واحدة**: بدل ما تفكر بكل المادة مرة وحدة، اختار موضوع واحد بس لمدة 20 دقيقة.\n3. **ذكّر حالك بالواقع**: علامة امتحان واحد ما بتحدد قيمتك كإنسان ولا مستقبلك كامل.\n4. **استراحة حقيقية**: ابعد عن الشاشة 5 دقائق، اشرب مي، وحرك جسمك شوي.\n\nإذا التوتر عم يأثر على نومك أو دراستك بشكل مستمر، التحدث مع مرشد الجامعة خطوة صحية ومفيدة.',
    contentEn:
      'Exam pressure is very common, especially when the material feels heavy and time feels short.\n\n1. **4-4-6 Breathing**: Inhale gently for 4 seconds, hold for 4 seconds, and exhale slowly for 6 seconds. Repeat 4 times.\n2. **One-Step Focus**: Instead of scanning the entire syllabus at once, pick one concrete topic for 20 minutes.\n3. **Reality Check**: One exam score does not define your worth or your entire future.\n4. **A Real Break**: Step away from screens for 5 minutes, drink water, and stretch.\n\nIf stress keeps affecting your sleep or focus, speaking with a university counselor is a healthy and supportive next step.',
    readingMinutes: 3,
    reviewStatus: 'pending_clinical_review',
    isPublished: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  },
  {
    id: 'res-academic-burnout-reset',
    slug: 'academic-burnout-reset',
    category: 'academic_burnout',
    titleAr: 'لما تحس إنك مستنزف دراسياً: كيف تعيد شحن طاقتك',
    titleEn: 'When Academic Burnout Hits: Rebuilding Your Energy',
    summaryAr: 'التعامل مع الإرهاق الدراسي وفقدان الشغف بدون جلد للذات.',
    summaryEn: 'Navigating study exhaustion and low motivation without harsh self-criticism.',
    contentAr:
      'الإرهاق الدراسي مش معناها إنك كسول — غالباً معناها إنك عم تضغط على حالك لفترة طويلة بدون راحة كافية.\n\n- **خفف المثالية شوي**: إنجاز 60% من المطلوب اليوم أفضل بكثير من التوقف الكامل بسبب التوتر.\n- **قسّم المهام الكبيرة**: حوّل "لازم أخلص المشروع" إلى خطوة صغيرة مثل "أفتح الملف وأكتب العناوين فقط".\n- **احمي وقت الراحة**: الراحة جزء من الإنتاجية، مش مكافأة بتستحقها بس لما تنهار.\n- **اطلب الدعم بدري**: احكي مع مرشد أكاديمي أو نفسي بالجامعة قبل ما يتراكم الضغط.',
    contentEn:
      'Academic burnout does not mean you are lazy — it usually means you have been pushing hard for too long without adequate recovery.\n\n- **Ease Perfectionism**: Completing 60% of a task today is far healthier than freezing completely.\n- **Shrink the First Step**: Turn "finish the entire project" into "open the document and outline three bullet points."\n- **Protect Recovery Time**: Rest is part of sustainable studying, not a reward earned only after exhaustion.\n- **Reach Out Early**: Talking with a campus counselor before pressure snowballs makes a real difference.',
    readingMinutes: 4,
    reviewStatus: 'pending_clinical_review',
    isPublished: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  },
  {
    id: 'res-breathing-54321',
    slug: 'breathing-and-grounding-54321',
    category: 'anxiety_breathing',
    titleAr: 'تمرين التأريض 5-4-3-2-1 لتهدئة القلق اللحظي',
    titleEn: 'The 5-4-3-2-1 Grounding Exercise for Overwhelming Moments',
    summaryAr: 'تمرين حسي سريع يرجّعك للحظة الحالية لما تتسارع أفكارك.',
    summaryEn: 'A quick sensory grounding practice to anchor yourself when thoughts race.',
    contentAr:
      'لما تحس إن أفكارك عم تتسارع أو صدرك مشدود، جرب هذا التمرين الهادئ:\n\n- **5 أشياء شايفها حواليك** (مثل مكتب، نافذة، كتاب، لون معين).\n- **4 أشياء بتقدر تلمسها** (الكرسي تحتك، ملابسك، سطح الطاولة).\n- **3 أصوات بتسمعها الآن** (صوت بعيد، تكييف، حركة بره).\n- **2 أشياء بتقدر تشمها** (قهوة، هواء، عطر خفيف).\n- **1 شيء لطيف بتذكّر حالك فيه** ("أنا بأمان الآن وهاي الموجة رح تهدى").\n\nهذا التمرين داعم ومساعد، وإذا نوبات القلق بتتكرر معك يُفضل التواصل مع مختص.',
    contentEn:
      'When your thoughts feel loud or your chest feels tight, gently walk through your senses:\n\n- **5 things you can see** around you.\n- **4 things you can physically feel** (the chair, your feet on the floor, a notebook).\n- **3 sounds you can hear** right now.\n- **2 scents you can notice** nearby.\n- **1 steady reminder** ("I am safe in this moment, and this wave will ease").\n\nThis exercise is a supportive grounding tool. If anxious waves happen frequently, reaching out to a qualified professional is encouraged.',
    readingMinutes: 3,
    reviewStatus: 'pending_clinical_review',
    isPublished: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  },
  {
    id: 'res-sleep-routine',
    slug: 'healthy-sleep-student-routine',
    category: 'sleep_routine',
    titleAr: 'تنظيم النوم والروتين اليومي لطالب الجامعة',
    titleEn: 'Building a Realistic Sleep & Daily Routine at University',
    summaryAr: 'عادات عملية بسيطة لتحسين النوم والتركيز خلال الفصل الدراسي.',
    summaryEn: 'Practical habits to steady your sleep schedule and daytime focus during the semester.',
    contentAr:
      'السهر المستمر لوقت متأخر بيزيد التوتر وبيخلي أبسط المشاكل تبين أصعب بكثير.\n\n1. **ثبّت وقت الاستيقاظ قد ما تقدر** حتى لو نمت متأخر شوي.\n2. **خفف الكافيين بعد العصر** خصوصاً القهوة ومشروبات الطاقة.\n3. **قاعدة 30 دقيقة قبل النوم**: خفف إضاءة التلفون وابعد عن أخبار ومحادثات الدراسة.\n4. **فرّغ أفكارك على ورقة**: اكتب 3 مهام لبكرة عشان عقلك ما يضل يعيدهم طول الليل.',
    contentEn:
      'Ongoing sleep deprivation amplifies stress and makes everyday challenges feel much heavier.\n\n1. **Anchor Your Wake Time** as consistently as your lecture schedule allows.\n2. **Ease Caffeine After Mid-Afternoon** including strong coffee and energy drinks.\n3. **30-Minute Wind-Down**: Dim screens and pause study chats before bed.\n4. **Brain Dump on Paper**: Write down tomorrow\'s top 3 tasks so your mind does not rehearse them all night.',
    readingMinutes: 4,
    reviewStatus: 'pending_clinical_review',
    isPublished: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  },
  {
    id: 'res-loneliness-adjustment',
    slug: 'loneliness-university-adjustment',
    category: 'loneliness_adjustment',
    titleAr: 'الشعور بالوحدة والتأقلم مع الحياة الجامعية',
    titleEn: 'Coping with Loneliness & Adjusting to Campus Life',
    summaryAr: 'أفكار دافئة وواقعية لما تحس إنك لحالك وسط الجامعة.',
    summaryEn: 'Warm, realistic steps when campus feels crowded yet isolating.',
    contentAr:
      'كتير طلاب بحسوا بالوحدة حتى وهم وسط مئات الطلاب بالحرم الجامعي — هذا شعور شائع جداً وما بيعني إن فيك أي خلل.\n\n- **ابدأ بتواصل بسيط**: سؤال صغير عن المحاضرة أو تحية لزميل بنفس القاعة خطوة كافية.\n- **شارك بنشاط واحد بتحبه**: نادي طلابي، فعالية تطوعية، أو ورشة عمل بالجامعة.\n- **خليك لطيف مع حالك**: بناء صداقات حقيقية بده وقت، ومش الكل بيلتقي بأصحابه من أول فصل.',
    contentEn:
      'Many students feel lonely even in a busy university — it is far more common than it looks and does not mean anything is wrong with you.\n\n- **Start Small**: A brief hello or a question about a shared lecture is enough to open a door.\n- **Join One Space You Enjoy**: A student club, workshop, or campus volunteering event.\n- **Be Patient With Yourself**: Real friendships take time to build.',
    readingMinutes: 3,
    reviewStatus: 'pending_clinical_review',
    isPublished: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  },
  {
    id: 'res-asking-for-help',
    slug: 'asking-for-help-counseling',
    category: 'university_counseling',
    titleAr: 'متى وكيف أطلب مساعدة من مرشد الجامعة؟',
    titleEn: 'When and How to Reach Out to a University Counselor',
    summaryAr: 'كيف تعرف إن الوقت مناسب تحكي مع مختص، وشو تتوقع من الجلسة الأولى.',
    summaryEn: 'Recognizing when professional support can help and what to expect in your first session.',
    contentAr:
      'طلب المساعدة مش ضعف — بالعكس، هو وعي وشجاعة إنك تهتم بحالك قبل ما تتعب أكثر.\n\n**متى يُنصح تتواصل مع مرشد؟**\n- لما التوتر أو الحزن يستمر لأكثر من أسبوعين.\n- لما يأثر الضغط على نومك، أكلك، أو قدرتك على حضور المحاضرات.\n- لما تحس إنك شايل هم كبير ومحتاج شخص مختص يسمعك بسرية.\n\n**خصوصيتك محفوظة**: في CampusX ما بنشارك محادثاتك الخاصة تلقائياً مع أي مرشد — أنت فقط بتختار شو تشارك عند تقديم طلب الدعم.\n\n*(ملاحظة: تفاصيل موقع وساعات عمل وحدة الإرشاد الجامعي قابلة للتحديث وفق الاعتماد الرسمي للجامعة.)*',
    contentEn:
      'Asking for support is not weakness — it is a thoughtful step to care for yourself before stress piles up.\n\n**When is it helpful to speak with a counselor?**\n- When stress, sadness, or overwhelm lingers for more than a couple of weeks.\n- When pressure affects your sleep, appetite, or ability to attend classes.\n- When you simply need a confidential space with a qualified human professional.\n\n**Your Privacy Comes First**: CampusX never shares your private AI chats automatically — you always choose what to share when submitting a support request.\n\n*(Note: Official ASU Counseling Unit room numbers and hours are configurable placeholders pending university confirmation.)*',
    readingMinutes: 4,
    reviewStatus: 'pending_clinical_review',
    isPublished: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  },
];

export function matchResourcesForTopic(
  message: string,
  allResources: WellnessResource[]
): WellnessResource[] {
  const lower = message.toLowerCase();
  const scored = allResources
    .filter((r) => r.isPublished)
    .map((r) => {
      let score = 0;
      if (
        r.category === 'exam_stress' &&
        /امتحان|اختبار|كويز|ميد|فاينل|exam|quiz|midterm|final/i.test(lower)
      ) {
        score += 3;
      }
      if (
        r.category === 'academic_burnout' &&
        /ارهاق|تعب|دراسة|شغف|burnout|exhausted|study|overwhelmed/i.test(lower)
      ) {
        score += 3;
      }
      if (
        r.category === 'anxiety_breathing' &&
        /قلق|توتر|خايف|متوتر|هلع|تنفس|anxious|anxiety|stress|nervous|panic/i.test(lower)
      ) {
        score += 3;
      }
      if (r.category === 'sleep_routine' && /نوم|سهر|ارق|تعبان|sleep|insomnia|tired/i.test(lower)) {
        score += 3;
      }
      if (
        r.category === 'loneliness_adjustment' &&
        /وحيد|وحدة|اصحاب|اصدقاء|لحالي|lonely|alone|friends|fit in/i.test(lower)
      ) {
        score += 3;
      }
      if (
        r.category === 'university_counseling' &&
        /مرشد|مختص|مساعدة|دعم|counselor|therapist|help|support/i.test(lower)
      ) {
        score += 2;
      }
      return { resource: r, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, 2).map((s) => s.resource);
}
