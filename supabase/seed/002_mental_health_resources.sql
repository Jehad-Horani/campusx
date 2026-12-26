-- ============================================================================
-- CampusX — Mental Health Assistant Seed Data
-- File: 002_mental_health_resources.sql
-- Note: These bilingual wellness articles are starter educational resources
-- marked as 'pending_clinical_review' until reviewed and approved by the
-- university's qualified counseling unit before production launch.
-- ============================================================================

INSERT INTO public.mental_health_resources (
  slug, category, title_ar, title_en, summary_ar, summary_en, content_ar, content_en, reading_minutes, review_status, is_published
) VALUES
(
  'exam-stress-grounding',
  'exam_stress',
  'كيف تهدّي توترك قبل الامتحان بـ 5 دقائق',
  'How to Calm Pre-Exam Stress in 5 Minutes',
  'خطوات بسيطة وواقعية لتخفيف ضغط الامتحانات وتنظيم أفكارك قبل دخول القاعة.',
  'Simple, practical steps to ease exam pressure and steady your focus before entering the hall.',
  E'ضغط الامتحانات شعور طبيعي جداً، خصوصاً لما تحس إن الوقت قصير والمادة كبيرة.\n\n1. **تنفس 4-4-6**: خذ نفس هادي لمدة 4 ثواني، اثبت 4 ثواني، وطلع النفس ببطء خلال 6 ثواني. كررها 4 مرات.\n2. **قاعدة خطوة واحدة**: بدل ما تفكر بكل المادة مرة وحدة، اختار موضوع واحد بس لمدة 20 دقيقة.\n3. **ذكّر حالك بالواقع**: علامة امتحان واحد ما بتحدد قيمتك كإنسان ولا مستقبلك كامل.\n4. **استراحة حقيقية**: ابعد عن الشاشة 5 دقائق، اشرب مي، وحرك جسمك شوي.\n\nإذا التوتر عم يأثر على نومك أو دراستك بشكل مستمر، التحدث مع مرشد الجامعة خطوة صحية ومفيدة.',
  E'Exam pressure is very common, especially when the material feels heavy and time feels short.\n\n1. **4-4-6 Breathing**: Inhale gently for 4 seconds, hold for 4 seconds, and exhale slowly for 6 seconds. Repeat 4 times.\n2. **One-Step Focus**: Instead of scanning the entire syllabus at once, pick one concrete topic for 20 minutes.\n3. **Reality Check**: One exam score does not define your worth or your entire future.\n4. **A Real Break**: Step away from screens for 5 minutes, drink water, and stretch.\n\nIf stress keeps affecting your sleep or focus, speaking with a university counselor is a healthy and supportive next step.',
  3,
  'pending_clinical_review',
  TRUE
),
(
  'academic-burnout-reset',
  'academic_burnout',
  'لما تحس إنك مستنزف دراسياً: كيف تعيد شحن طاقتك',
  'When Academic Burnout Hits: Rebuilding Your Energy',
  'التعامل مع الإرهاق الدراسي وفقدان الشغف بدون جلد للذات.',
  'Navigating study exhaustion and low motivation without harsh self-criticism.',
  E'الإرهاق الدراسي مش معناها إنك كسول — غالباً معناها إنك عم تضغط على حالك لفترة طويلة بدون راحة كافية.\n\n- **خفف المثالية شوي**: إنجاز 60% من المطلوب اليوم أفضل بكثير من التوقف الكامل بسبب التوتر.\n- **قسّم المهام الكبيرة**: حوّل "لازم أخلص المشروع" إلى خطوة صغيرة مثل "أفتح الملف وأكتب العناوين فقط".\n- **احمي وقت الراحة**: الراحة جزء من الإنتاجية، مش مكافأة بتستحقها بس لما تنهار.\n- **اطلب الدعم بدري**: احكي مع مرشد أكاديمي أو نفسي بالجامعة قبل ما يتراكم الضغط.',
  E'Academic burnout does not mean you are lazy — it usually means you have been pushing hard for too long without adequate recovery.\n\n- **Ease Perfectionism**: Completing 60% of a task today is far healthier than freezing completely.\n- **Shrink the First Step**: Turn "finish the entire project" into "open the document and outline three bullet points."\n- **Protect Recovery Time**: Rest is part of sustainable studying, not a reward earned only after exhaustion.\n- **Reach Out Early**: Talking with a campus counselor before pressure snowballs makes a real difference.',
  4,
  'pending_clinical_review',
  TRUE
),
(
  'breathing-and-grounding-54321',
  'anxiety_breathing',
  'تمرين التأريض 5-4-3-2-1 لتهدئة القلق اللحظي',
  'The 5-4-3-2-1 Grounding Exercise for Overwhelming Moments',
  'تمرين حسي سريع يرجّعك للحظة الحالية لما تتسارع أفكارك.',
  'A quick sensory grounding practice to anchor yourself when thoughts race.',
  E'لما تحس إن أفكارك عم تتسارع أو صدرك مشدود، جرب هذا التمرين الهادئ:\n\n- **5 أشياء شايفها حواليك** (مثل مكتب، نافذة، كتاب، لون معين).\n- **4 أشياء بتقدر تلمسها** (الكرسي تحتك، ملابسك، سطح الطاولة).\n- **3 أصوات بتسمعها الآن** (صوت بعيد، تكييف، حركة بره).\n- **2 أشياء بتقدر تشمها** (قهوة، هواء، عطر خفيف).\n- **1 شيء لطيف بتذكّر حالك فيه** ("أنا بأمان الآن وهاي الموجة رح تهدى").\n\nهذا التمرين داعم ومساعد، وإذا نوبات القلق بتتكرر معك يُفضل التواصل مع مختص.',
  E'When your thoughts feel loud or your chest feels tight, gently walk through your senses:\n\n- **5 things you can see** around you.\n- **4 things you can physically feel** (the chair, your feet on the floor, a notebook).\n- **3 sounds you can hear** right now.\n- **2 scents you can notice** nearby.\n- **1 steady reminder** ("I am safe in this moment, and this wave will ease").\n\nThis exercise is a supportive grounding tool. If anxious waves happen frequently, reaching out to a qualified professional is encouraged.',
  3,
  'pending_clinical_review',
  TRUE
),
(
  'healthy-sleep-student-routine',
  'sleep_routine',
  'تنظيم النوم والروتين اليومي لطالب الجامعة',
  'Building a Realistic Sleep & Daily Routine at University',
  'عادات عملية بسيطة لتحسين النوم والتركيز خلال الفصل الدراسي.',
  'Practical habits to steady your sleep schedule and daytime focus during the semester.',
  E'السهر المستمر لوقت متأخر بيزيد التوتر وبيخلي أبسط المشاكل تبين أصعب بكثير.\n\n1. **ثبّت وقت الاستيقاظ قد ما تقدر** حتى لو نمت متأخر شوي.\n2. **خفف الكافيين بعد العصر** خصوصاً القهوة ومشروبات الطاقة.\n3. **قاعدة 30 دقيقة قبل النوم**: خفف إضاءة التلفون وابعد عن أخبار ومحادثات الدراسة.\n4. **فرّغ أفكارك على ورقة**: اكتب 3 مهام لبكرة عشان عقلك ما يضل يعيدهم طول الليل.',
  E'Ongoing sleep deprivation amplifies stress and makes everyday challenges feel much heavier.\n\n1. **Anchor Your Wake Time** as consistently as your lecture schedule allows.\n2. **Ease Caffeine After Mid-Afternoon** including strong coffee and energy drinks.\n3. **30-Minute Wind-Down**: Dim screens and pause study chats before bed.\n4. **Brain Dump on Paper**: Write down tomorrow''s top 3 tasks so your mind does not rehearse them all night.',
  4,
  'pending_clinical_review',
  TRUE
),
(
  'loneliness-university-adjustment',
  'loneliness_adjustment',
  'الشعور بالوحدة والتأقلم مع الحياة الجامعية',
  'Coping with Loneliness & Adjusting to Campus Life',
  'أفكار دافئة وواقعية لما تحس إنك لحالك وسط الجامعة.',
  'Warm, realistic steps when campus feels crowded yet isolating.',
  E'كتير طلاب بحسوا بالوحدة حتى وهم وسط مئات الطلاب بالحرم الجامعي — هذا شعور شائع جداً وما بيعني إن فيك أي خلل.\n\n- **ابدأ بتواصل بسيط**: سؤال صغير عن المحاضرة أو تحية لزميل بنفس القاعة خطوة كافية.\n- **شارك بنشاط واحد بتحبه**: نادي طلابي، فعالية تطوعية، أو ورشة عمل بالجامعة.\n- **خليك لطيف مع حالك**: بناء صداقات حقيقية بده وقت، ومش الكل بيلتقي بأصحابه من أول فصل.',
  E'Many students feel lonely even in a busy university — it is far more common than it looks and does not mean anything is wrong with you.\n\n- **Start Small**: A brief hello or a question about a shared lecture is enough to open a door.\n- **Join One Space You Enjoy**: A student club, workshop, or campus volunteering event.\n- **Be Patient With Yourself**: Real friendships take time to build.',
  3,
  'pending_clinical_review',
  TRUE
),
(
  'asking-for-help-counseling',
  'university_counseling',
  'متى وكيف أطلب مساعدة من مرشد الجامعة؟',
  'When and How to Reach Out to a University Counselor',
  'كيف تعرف إن الوقت مناسب تحكي مع مختص، وشو تتوقع من الجلسة الأولى.',
  'Recognizing when professional support can help and what to expect in your first session.',
  E'طلب المساعدة مش ضعف — بالعكس، هو وعي وشجاعة إنك تهتم بحالك قبل ما تتعب أكثر.\n\n**متى يُنصح تتواصل مع مرشد؟**\n- لما التوتر أو الحزن يستمر لأكثر من أسبوعين.\n- لما يأثر الضغط على نومك، أكلك، أو قدرتك على حضور المحاضرات.\n- لما تحس إنك شايل هم كبير ومحتاج شخص مختص يسمعك بسرية.\n\n**خصوصيتك محفوظة**: في CampusX ما بنشارك محادثاتك الخاصة تلقائياً مع أي مرشد — أنت فقط بتختار شو تشارك عند تقديم طلب الدعم.\n\n*(ملاحظة: تفاصيل موقع وساعات عمل وحدة الإرشاد الجامعي قابلة للتحديث وفق الاعتماد الرسمي للجامعة.)*',
  E'Asking for support is not weakness — it is a thoughtful step to care for yourself before stress piles up.\n\n**When is it helpful to speak with a counselor?**\n- When stress, sadness, or overwhelm lingers for more than a couple of weeks.\n- When pressure affects your sleep, appetite, or ability to attend classes.\n- When you simply need a confidential space with a qualified human professional.\n\n**Your Privacy Comes First**: CampusX never shares your private AI chats automatically — you always choose what to share when submitting a support request.\n\n*(Note: Official ASU Counseling Unit room numbers and hours are configurable placeholders pending university confirmation.)*',
  4,
  'pending_clinical_review',
  TRUE
)
ON CONFLICT (slug) DO NOTHING;

-- ============================================================================
-- COUNSELOR ACCOUNT SETUP NOTE:
-- Do NOT hardcode weak plaintext passwords in SQL.
-- Instead, visit /counselor in your deployed app and use the secure first-run
-- counselor registration form (protected by COUNSELOR_SETUP_CODE) which hashes
-- passwords using Node.js scrypt with per-user random salt.
-- ============================================================================
