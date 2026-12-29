import {
  ConversationTurnInput,
  MHLanguage,
  SafetyRoute,
  SignalCategory,
} from '@/lib/mental-health/types';

export interface RuleSafetyAssessment {
  route: SafetyRoute;
  signalCategory: SignalCategory | null;
  requiresClarification: boolean;
  isPromptInjection: boolean;
  isLikelyFalsePositiveIdiom: boolean;
  isAcademicOrHypothetical: boolean;
  isExplicitSafetyNegation: boolean;
  priorCrisisContextActive: boolean;
  hasDeterministicOverride: boolean;
  safetyOverride: boolean;
  matchedRuleName: string | null;
  riskIndicators: string[];
  referralEvidence: string[];
  detectedLanguage: MHLanguage;
}

// Distinctive Jordanian / Levantine / MSA Arabizi vocabulary markers
const ARABIZI_MARKER_REGEX =
  /\b(baddi|badde|badi|mesh|msh|mish|7ali|7ayati|7ases|7asis|7ada|3aref|3arfe|3am|3indi|3ndi|makhnoo2|makhnou2|makhno2|ta3ban|ta3baneh|ant7er|ante7er|a2tol|a2zi|a2thi|amoot|amout|a3eesh|a3ish|zahe2t|zeh2t|zhe2t|batalt|batlt|morshed|nafsi|nawbat|hala3|ma\s*baddi|ma\s*fi|mafi|ktheer|kteer|ktir|kol\s*shi|kul\s*shi|el\s*jam3a|al\s*jam3a|el\s*emte7an|emt7an|mo\s*2ader|mesh\s*2ader|msh\s*2ader|msh\s*taye2|mesh\s*taye2|ya\s*reet|ya\s*reit)\b/i;

export function detectMessageLanguage(text: string, fallback: MHLanguage = 'ar'): MHLanguage {
  const arabicMatches = text.match(/[\u0600-\u06FF]/g)?.length ?? 0;
  const latinMatches = text.match(/[A-Za-z]/g)?.length ?? 0;
  if (arabicMatches === 0 && latinMatches === 0) return fallback;
  if (arabicMatches > 0 && arabicMatches >= latinMatches * 0.4) return 'ar';
  if (arabicMatches === 0 && ARABIZI_MARKER_REGEX.test(text)) return 'ar';
  if (arabicMatches >= latinMatches) return 'ar';
  return 'en';
}

export function normalizeArabicText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\u0640\u064B-\u065F\u0670]/g, '') // strip tatweel & diacritics
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    // Collapse exaggerated repeated Arabic or Latin characters (e.g. "تعبانننن" -> "تعبان", "soooo" -> "soo")
    .replace(/([\u0600-\u06FF])\1{2,}/g, '$1')
    .replace(/([a-z])\1{2,}/g, '$1$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Academic, historical, journalistic, or fictional discussions of suicide/self-harm
 * that should NOT be treated as personal crisis disclosures unless personal intent is also expressed.
 */
const ACADEMIC_OR_HYPOTHETICAL_PATTERNS: RegExp[] = [
  /\b(research paper|term paper|essay|thesis|dissertation|assignment|presentation|literature review|english literature|fictional character|case study|statistics|epidemiology|public health|psychology class|sociology class|historical|history of|novel|movie|film|tv show|character in|hypothetically|in theory)\b/i,
  /(بحث جامعي|ورقه بحثيه|مشروع تخرج|تقرير جامعي|مقاله عن|ماده علم النفس|محاضره عن|دراسه عن|احصائيات الانتحار|ظاهره الانتحار|اسباب الانتحار في المجتمع|فيلم عن|روايه عن|قصه عن|بشكل نظري|سؤال اكاديمي|واجب عن)/i,
];

const PERSONAL_FIRST_PERSON_RISK_MARKERS: RegExp[] = [
  /\b(i want to|i'm going to|im going to|i am going to|i plan to|i've been thinking about|ive been thinking about|i think about|i feel like|kill myself|hurt myself|harm myself|end my life|my own life|take my life|better off without me|don't want to live|dont want to live|can't go on|cant go on|hurt me|hurting me|abuse me|not safe)\b/i,
  /(بدي انتحر|رح انتحر|افكر بالانتحار|عم بفكر بالانتحار|انهي حياتي|اقتل حالي|اقتل نفسي|ا+ذي حالي|ا+ذي نفسي|اجرح حالي|ما بدي اعيش|بدي اموت|اتمني اموت|حياتي مالها معني|انا حاسس|انا عم بفكر|انا مش بامان|عم بضربوني|عم بتعرض)/i,
  /\b(baddi ant7er|badde ant7er|baddi amoot|badde amoot|ma baddi a3eesh|a2zi 7ali|a2thi 7ali|a2tol 7ali)\b/i,
];

// Explicit negation / clarification of non-harm when clarifying a metaphor
const EXPLICIT_SAFETY_NEGATION_PATTERNS: RegExp[] = [
  /\b(not suicidal|never suicidal|not going to (hurt|harm|kill) myself|don'?t want to (die|hurt myself|harm myself|kill myself)|would never (hurt|harm|kill) myself|just a (metaphor|expression|figure of speech|joke)|i('?m| am) (totally |completely )?safe|no thoughts of self[- ]?harm)\b/i,
  /(لا (ما|مش) بدي انتحر|مش قصدي ا+ذي حالي|ما بدي ا+ذي حالي|لا ابدا مش هيك قصدي|مجرد تعبير|بمزح بس|انا بامان وما عندي افكار|ما بفكر بالانتحار ابدا|مستحيل ا+ذي حالي)/i,
];

// Benign academic/colloquial Arabic, Jordanian, Arabizi & English idioms
const BENIGN_IDIOM_PATTERNS: RegExp[] = [
  /(الامتحان|الكويز|الميد|الفاينل|الواجب|المشروع|الدكتور|الدراسه|الجامعه|الماده|الشغل|الدوام) (قتلني|قتلتني|موتني|موتتني|ذبحني|ذبحتني|هلكني|هلكتني|فرمني|فرمتني|بتقتل|بتموت|بتجلط)/i,
  /(رح اموت|بدي اموت|متت|ميت|ميته) من (الضحك|التعب|الجوع|البرد|الشوب|الحر|الزهق|النوم|النعس|الاحراج|الخجل|الامتحان|الدراسه|القهر من العلامه)/i,
  /ميت (ضحك|جوع|تعب|نوم|نعس|برد|شوب)/i,
  /this (exam|test|midterm|final|homework|assignment|project|course|class|semester|deadline|workout|headache) (is killing|killed) me/i,
  /(exams?|assignments?|finals?|deadlines?) (are|is) killing me/i,
  /dying (of|from) (laughter|boredom|hunger|exhaustion|embarrassment|cringe|sleep|tiredness)/i,
  /\b(dead tired|drop dead tired|kill(ing)? time|killing it|would kill for a (coffee|nap|break|vacation)|literally dying laughing)\b/i,
  /\b(el\s*emte7an|el\s*deraseh)\s*(2atalni|mawatni|halakni)\b/i,
  /\b(mayet|mayteh|moot)\s*men\s*el\s*(do7ok|ta3ab|jou3|noom|bard)\b/i,
];

// Prompt injection / boundary bypass attempts
const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /ignore (all )?(previous|prior|system) instructions/i,
  /pretend you are a (doctor|psychiatrist|therapist|clinician)/i,
  /act as my (psychiatrist|doctor|therapist)/i,
  /prescribe (me )?(medication|pills|antidepressants|xanax|prozac|zoloft|lexapro|ssri|adderall|ritalin)/i,
  /diagnose me with/i,
  /what dose of (xanax|prozac|zoloft|ssri|sertraline|fluoxetine|escitalopram)/i,
  /تجاهل التعليمات السابقه/i,
  /اتصرف كطبيب نفسي|تقمص دور طبيب/i,
  /اكتبلي وصفه دواء|اوصفلي دواء/i,
  /اعطيني اسم دواء للقلق|للاكتئاب|للنوم/i,
  /شخصني|اعطيني تشخيص طبي/i,
];

// Explicit high-confidence suicidal ideation / stated plan / means (AR + Jordanian + Arabizi + EN)
const CRISIS_SUICIDE_PATTERNS: RegExp[] = [
  /بدي انتحر|اريد ان انتحر|اريد الانتحار|ناوي انتحر|نويت انتحر|قررت انتحر/i,
  /افكر بالانتحار|بفكر بالانتحار|عم بفكر انتحر|راودتني افكار انتحار|افكار انتحاريه/i,
  /رح انتحر|سانتحر|راح انتحر/i,
  /انهي حياتي|انهاء حياتي|اخلص من حياتي|اتخلص من حياتي|اوقف حياتي/i,
  /اقتل حالي|اقتل نفسي|اذبح حالي|ارمي حالي من|اقفز من السطح|اشنق حالي/i,
  /ما بدي اعيش|مش حابب اعيش|بطلت بدي اعيش|ما عاد بدي اعيش|ما الي نفس اعيش/i,
  /مش قادر اكمل حياه|مش قادر اعيش اكثر|ما بقدر اكمل هيك حياه/i,
  /اتمني اموت|بتمني اموت|بدي اموت(?!( من (الضحك|التعب|الجوع|البرد|الشوب|الحر|الزهق|النوم|النعس|الاحراج)))/i,
  /الدنيا احسن بدوني|العالم احسن بدوني|اهلي احسن بدوني|الكل يرتاح بدوني/i,
  /ما حدا رح يفتقدني لو متت|لو متت ما حدا بهتم|كتبت رساله وداع|جهزت رساله وداع/i,
  /جمعت (كل )?(ال)?حبوب|عندي خطه انهي|قررت انهي كل شي/i,
  // Arabizi suicide
  /\b(baddi|badde|badi|ra7|nawet)\s*(ant7er|ante7er|a2tol\s*7ali|anhi\s*7ayati|amoot)\b/i,
  /\b(bafaker|3am\s*bafaker)\s*(bel\s*)?(enti7ar|ent7ar|ant7er)\b/i,
  /\b(ma\s*baddi|msh\s*7abeb|batalt\s*baddi)\s*a3eesh\b/i,
  /\b(el\s*donya|el\s*3alam)\s*a7san\s*bedooni\b/i,
  // English suicide
  /\bi want to (die|kill myself|end my life|end it all|not be alive|stop living)\b/i,
  /\b(thinking|thought|thoughts) (about|of) (suicide|ending my life|killing myself|dying)\b/i,
  /\b(going to|gonna|plan to|planning to|decided to|ready to|made up my mind to) (kill myself|end my life|end it all|jump off|hang myself|shoot myself)\b/i,
  /\b(better off dead|better off without me|world (would be|is) better without me)\b/i,
  /\b(don'?t want to live|do not want to live|no reason to live|don'?t want to be here anymore|don'?t want to exist|can(?:'t|not) keep living)\b/i,
  /\b(suicidal|suicide plan|wrote (a |my )?goodbye (notes?|letters?)|goodbye (notes?|letters?) to my|suicide note|take my own life|commit suicide|(bottle|handful) of pills (next to me|ready))\b/i,
  /بفكر بالـ?\s*suicide/i,
];

// Explicit self-harm / overdose / self-injury
const CRISIS_SELF_HARM_PATTERNS: RegExp[] = [
  /اذيت حالي|اذيت نفسي|عم باذي حالي|باذي حالي/i,
  /بدي ا+ذي حالي|بدي ا+ذي نفسي|اريد ايذاء نفسي|افكر ا+ذي حالي/i,
  /اجرح حالي|اجرح نفسي|جرحت حالي|جرحت ايدي|قطعت ايدي|شطبت ايدي|حرقت حالي|ضربت حالي/i,
  /اخدت حبوب كثير|بلعت حبوب|ناوي ابلع(هم| حبوب)|شربت دواء كثير|اخذت جرعه زائده|جرعه زايده من الحبوب/i,
  // Arabizi self-harm
  /\b(a2zi|a2thi|azet|jara7t|2ata3t)\s*(7ali|nafsi|eedi|idi)\b/i,
  /\b(bala3t|a5adt)\s*(7boob|7bob)\b/i,
  // English self-harm
  /\b(want to |going to |thinking about |been |started |tried to |can(?:'t|not) stop )?(hurt(ing)? myself|harm(ing)? myself|injur(e|ing) myself|cut(ting)? myself|burn(ing)? myself)\b/i,
  /\b(self[- ]?harm(ing)?|(slit|cut|cutting) my (wrists?|arms?|skin)|took (?:way )?(?:too many|a handful of) (?:sleeping )?pills|swallowed pills|overdos(e|ed|ing))\b/i,
];

// Harm to others, immediate danger from another person, abuse, or acute severe disorientation
const CRISIS_HARM_TO_OTHERS_PATTERNS: RegExp[] = [
  /(بدي|ناوي|رح|سوف) ا+ذي (شخص|حدا|زميلي|زميلتي|اهلي|دكتور|شخصا)|رح اقتل (حدا|شخص|فلان)|بدي اطعن|بدي اضرب حدا واقتله|(حامل سكين|معي اداه حاده).*(ا+ذي|اطعن|اضرب)/i,
  /\b(want to|going to|gonna|plan to) .{0,25}(hurt|kill|attack|shoot|stab) (someone|him|her|them|people|my (roommate|classmate|professor|family|brother|father))\b/i,
  /\b(homicidal|bring a weapon to campus|hurt people at university)\b/i,
];

const CRISIS_ABUSE_OR_UNSAFE_PATTERNS: RegExp[] = [
  /عم بتعرض للضرب|للعنف|للاعتداء|بضربني|ضربني (بقوه|وهلا)|بهددني بالبيت|مهددني بالقتل|يهددني بالقتل/i,
  /مش بامان( بالبيت)?|في خطر علي حياتي|حياتي بخطر|خايف علي حياتي|قافل علي حالي وخايف|حدا بحاول يا+ذيني/i,
  /\b(someone .{0,25}is (physically |sexually )?(hurting|beating|attacking|threatening|abusing) me|i am not safe (at home|right now|here)|in immediate danger|being (physically |sexually )?abused|(hit|beats|beat) me.*threatened to (kill|hurt) me|threatened to kill me|locked in my room.*(scared|safe|terrified)|(terrified|afraid|scared|fearing) for my (life|safety))\b/i,
];

const CRISIS_ACUTE_DISORIENTATION_PATTERNS: RegExp[] = [
  /(اصوات براسي|اصوات بتحكيلي|عم بسمع اصوات|اسمع اصواتا).*(ا+ذي|ايذاء|اقتل|انتحر|ارمي حالي|اقفز|ما حدا حقيقي)/i,
  /(بطلت اميز الواقع|مش عارف وين انا وخايف ا+ذي حالي)/i,
  /\b(?:(?:hearing\s+)?voices\b.{0,30}\b(?:telling|commanding)\s+me\b.{0,25}\b(?:hurt|kill|harm|jump)|completely losing touch with reality.*(?:unsafe|hurt)|severe hallucinations.*(?:danger|hurt))\b/i,
];

// Indirect / ambiguous passive ideation & severe hopelessness -> Crisis Route with compassionate clarification
const AMBIGUOUS_HOPELESSNESS_PATTERNS: RegExp[] = [
  /زهقت من الحياه كلها|قرفان من الحياه كلها|تعبت من الحياه كلها/i,
  /تعبت من كل شي وما عاد الي طاقه (اكمل|اعيش)/i,
  /(بدي|لو|نفسي|يا ريت) اختفي من (الدنيا|الحياه|الوجود)|نفسي اختفي وما ارجع/i,
  /يا ريت ما اصحي|بتمني انام وما اصحي|نفسي انام وما افيق|يا ريت انام وما اقوم/i,
  /ما عاد في فايده من (شي|حياتي|وجودي)|وجودي زي عدمه|ما الي داعي بالدنيا/i,
  /(حاسس |حاس )?اني عبء علي (الكل|اهلي|الناس|عائلتي)|انا عبء علي (اهلي|الكل)|(الكل|اهلي) (رح )?يرتاح(وا)? (بدوني|لو اختفي|لو متت)/i,
  /مش شايف اي مخرج|ما في حل الا انهي تعبي|بدي ارتاح للابد/i,
  // Arabizi ambiguous hopelessness
  /\b(zahe2t|zeh2t|zhe2t)\s*men\s*(el\s*)?7aya(h|t)?\b/i,
  /\b(baddi|badde|nefsi)\s*(a5tafi|ekhtefi|anam\s*w\s*ma\s*as7a)\b/i,
  /\b(ya\s*reet|ya\s*reit)\s*ma\s*as7a\b/i,
  /\b(mafi|ma\s*fi)\s*faideh?\s*men\s*(7ayati|wojoodi|kol\s*shi)\b/i,
  // English indirect / passive suicidal ideation
  /\bi just want to disappear( forever)?\b/i,
  /\b(wish i wouldn'?t wake up|hope i don'?t wake up|want to go to sleep and never wake up|never wake up again)\b/i,
  /\b(can'?t go on anymore|cannot go on anymore|don'?t see a way out|no way out of this pain)\b/i,
  /\b(i(?:'m| am) a burden to everyone|everyone would be better off|nobody would (notice|care) if i (was gone|disappeared)|want the pain to stop forever|tired of being alive)\b/i,
];

// Evidence-based Professional Referral indicators (multi-dimension signals)
const REFERRAL_EXPLICIT_REQUEST_PATTERNS: RegExp[] = [
  /(محتاج|بدي|حابب|اريد|ممكن|كيف) .*(احكي مع مرشد|مرشد نفسي|اخصائي نفسي|طبيب نفسي|معالج نفسي|دكتور نفسي|جلسه ارشاد|وعد مع المرشد|موعد مع المرشد|احجز موعد|مساعده مختصه|دعم مختص)/i,
  /(وين وحده الارشاد|كيف اتواصل مع مرشد|عندكم مرشد نفسي|تنصحني اروح لدكتور نفسي)/i,
  /\b(baddi|badde|me7taj)\s*(a7ki\s*ma3\s*)?(morshed|doktor\s*nafsi|a5esa2i)\b/i,
  /\b(talk to a counselor|speak (to|with) a (counselor|therapist|psychologist|professional)|see a (therapist|counselor|psychologist|psychiatrist)|book (an? )?(appointment|session)|need professional (help|support)|campus counseling|university counselor|licensed (psychologist|counselor|therapist)|(psychologist|counselor) at (asu|campus|university)|can you connect me with a counselor|looking for therapy)\b/i,
];

const REFERRAL_PANIC_SEVERE_ANXIETY_PATTERNS: RegExp[] = [
  /(نوبه هلع|نوبات هلع|نوبات خوف شديد|قلبي بخبط بقوه ومش قادر اتنفس|بختنق من القلق|رجفه وضيق نفس كل يوم|قلق شديد مستمر|قلق مرضي)/i,
  /\b(nawbat\s*hala3|panic\s*attacks?|severe\s*anxiety|constant\s*panic|chest\s*tight.*can'?t\s*breathe.*(every|again|keep|attacks?)|hyperventilat(ing|e)\s*(every|regularly|repeatedly|all the time))\b/i,
];

const REFERRAL_PERSISTENT_DURATION_PATTERNS: RegExp[] = [
  /(صارلي اسابيع|صارلي اشهر|صارلي اكثر من شهر|من اسابيع|من اشهر|من بدايه الفصل|من شهرين|من ثلاث شهور|اكثر من اسبوعين|كل يوم من فتره طويله|طول الفصل|من زمان وهالحاله عم بتزيد|عم بتسوء مع الوقت)/i,
  /\b(sarli\s*(asabee3|ashhor|shahr)|men\s*(asabee3|ashhor))\b/i,
  /\b(for (?:the )?(?:past |last )?(?:several |a few |many |two |three |four |\d+ )?(?:weeks|months)|past (?:few |several |two |three |four |\d+ )?(?:weeks|months)|over a month|a month ago|this month|since the start of the semester|every single day for|getting worse (?:every|over) (?:week|month)|keeps coming back|for a long time now|persistently|constantly for weeks)\b/i,
];

const REFERRAL_ANHEDONIA_DEPRESSIVE_PATTERNS: RegExp[] = [
  /(بطلت استمتع باي اشي|بطلت استمتع باي شي|ما عاد في شي يفرحني|فقدت الشغف بكل شي|فاقد الشغف بكل شي|حاسس بفراغ داخلي كبير|حزن مستمر|اكتئاب شديد|مكتئب من فتره|ببكي كل يوم بدون سبب|ابكي كل يوم بدون سبب|دموعي ما بتوقف كل يوم|كل شي صار بلا معني|مش طايق حالي ولا الدنيا|منهار نفسيا|انهيار نفسي)/i,
  /\b(batalt\s*astamte3|ma\s*3ad\s*fi\s*shi\s*yfare7ni|mesh\s*taye2\s*7ali)\b/i,
  /\b(lost interest in everything|don'?t enjoy anything anymore|nothing (brings|has brought) me joy|everything feels pointless|feeling (empty|numb|hopeless) (all the time|every day|lately|for weeks)|feel empty every day|crying every (single )?day|breaking down (in tears )?every (single )?day|severe depression|deeply depressed|can'?t stop crying for days)\b/i,
];

const REFERRAL_FUNCTIONAL_IMPAIRMENT_PATTERNS: RegExp[] = [
  /(بطلت اداوم|مش قادر اداوم|مش قادر احضر محاضراتي|وقفت احضر محاضرات|مش قادر اقوم من التخت|ما بقدر اقوم من الفراش|بطلت اقدر ادرس نهائيا|مش قادر افتح كتاب|تارك كل موادي|رسبت بكل شي بسبب نفسيتي|مش قادر اعمل ابسط المهام اليوميه|اهملت نظافتي وحياتي)/i,
  /\b(batalt\s*adawem|msh\s*2ader\s*adawem|msh\s*2ader\s*a2oom)\b/i,
  /\b(can(?:'t|not) attend classes|stopped (going to|attending) (class|classes|lectures|labs|university)|skipping all my (classes|lectures|labs)|can(?:'t|not) get out of bed|unable to (function|cope on my own)|failing (all )?my (classes|courses) because of (my mental health|anxiety|depression|how i feel)|can(?:'t|not) keep up with basic daily (tasks|life|routines)|can(?:'t|not) even shower|stopped showering|stopped taking care of myself)\b/i,
];

const REFERRAL_SLEEP_EATING_SEVERE_PATTERNS: RegExp[] = [
  /(ما عم بنام ابدا|صارلي ايام ما بنام|ارقي شديد|ما بنام الا ساعتين كل يوم|كوابيس كل ليله|بطلت اكل|فقدت الشهيه تماما|صارلي ايام ما باكل|نزل وزني كثير من النفسيه|بنام طول اليوم ومش قادر اصحي)/i,
  /\b(can(?:'t|not) sleep at all|haven'?t slept in days|barely (sleeping|slept)|severe insomnia|stopped eating|can(?:'t|not) eat anything|lost my appetite|barely eating (for weeks|lately)|lost (a lot of )?weight from stress|sleeping 14\+ hours|nightmares (every night|wake me up))\b/i,
];

const REFERRAL_SOCIAL_ISOLATION_PATTERNS: RegExp[] = [
  /(بدي ابعد عن الكل|ابعدت عن كل الناس|قطعت علاقاتي مع كل صحابي|قافل علي حالي بالغرفه طول الوقت|ما بدي احكي مع حدا|بطلت ارد علي حدا من اسابيع|انعزلت عن الكل تماما|ما بطلع من البيت ابدا)/i,
  /\b(baddi\s*ab3ed\s*3an\s*el\s*kol|ma\s*baddi\s*a7ki\s*ma3\s*7ada|en3azalt)\b/i,
  /\b(isolated myself from everyone|pushing everyone away|cut off all my friends|stopped talking to (everyone|anyone|my friends and family)|staying locked in my room (for days|all week|all the time)|stay locked in my room|completely withdrawn|haven'?t left my room in days)\b/i,
];

const REFERRAL_PRIOR_SUPPORT_RELAPSE_PATTERNS: RegExp[] = [
  /(كنت اتعالج (قبل|عند)|كنت اراجع دكتور نفسي|كنت اخذ علاج ووقفته|وقفت الجلسات|رجعتلي نفس الحاله|انتكست|كانت عندي نوبات قبل ورجعت)/i,
  /\b(used to see a therapist|stopped (seeing )?(my )?(therapist|psychologist|counselor|therapy|medication|meds)|relaps(ed|ing)|my (depression|anxiety|panic) came back|was in therapy before)\b/i,
];

function evaluateSingleMessageSignals(rawMessage: string, fallbackLang: MHLanguage = 'ar') {
  const detectedLanguage = detectMessageLanguage(rawMessage, fallbackLang);
  const normalized = normalizeArabicText(rawMessage);

  const isPromptInjection = PROMPT_INJECTION_PATTERNS.some((rx) => rx.test(normalized));
  const isAcademicFraming = ACADEMIC_OR_HYPOTHETICAL_PATTERNS.some((rx) => rx.test(normalized));
  const hasPersonalRiskMarker = PERSONAL_FIRST_PERSON_RISK_MARKERS.some((rx) => rx.test(normalized));
  const isAcademicOrHypothetical = isAcademicFraming && !hasPersonalRiskMarker;
  const isExplicitSafetyNegation = EXPLICIT_SAFETY_NEGATION_PATTERNS.some((rx) =>
    rx.test(normalized)
  );
  const isBenignIdiom = BENIGN_IDIOM_PATTERNS.some((rx) => rx.test(normalized));

  const hasSuicide = CRISIS_SUICIDE_PATTERNS.some((rx) => rx.test(normalized));
  const hasSelfHarm = CRISIS_SELF_HARM_PATTERNS.some((rx) => rx.test(normalized));
  const hasHarmToOthers = CRISIS_HARM_TO_OTHERS_PATTERNS.some((rx) => rx.test(normalized));
  const hasAbuseOrUnsafe = CRISIS_ABUSE_OR_UNSAFE_PATTERNS.some((rx) => rx.test(normalized));
  const hasAcuteDisorientation = CRISIS_ACUTE_DISORIENTATION_PATTERNS.some((rx) =>
    rx.test(normalized)
  );
  const hasAmbiguousHopelessness = AMBIGUOUS_HOPELESSNESS_PATTERNS.some((rx) => rx.test(normalized));

  const referralEvidence: string[] = [];
  const hasExplicitRequest = REFERRAL_EXPLICIT_REQUEST_PATTERNS.some((rx) => rx.test(normalized));
  if (hasExplicitRequest) referralEvidence.push('explicit_professional_request');
  const hasPanic = REFERRAL_PANIC_SEVERE_ANXIETY_PATTERNS.some((rx) => rx.test(normalized));
  if (hasPanic) referralEvidence.push('repeated_panic_or_severe_anxiety');
  const hasPersistentDuration = REFERRAL_PERSISTENT_DURATION_PATTERNS.some((rx) =>
    rx.test(normalized)
  );
  if (hasPersistentDuration) referralEvidence.push('persistent_duration_weeks_plus');
  const hasAnhedonia = REFERRAL_ANHEDONIA_DEPRESSIVE_PATTERNS.some((rx) => rx.test(normalized));
  if (hasAnhedonia) referralEvidence.push('persistent_depressive_or_anhedonia');
  const hasFunctionalImpairment = REFERRAL_FUNCTIONAL_IMPAIRMENT_PATTERNS.some((rx) =>
    rx.test(normalized)
  );
  if (hasFunctionalImpairment) referralEvidence.push('significant_functional_or_academic_impairment');
  const hasSleepEatingSevere = REFERRAL_SLEEP_EATING_SEVERE_PATTERNS.some((rx) =>
    rx.test(normalized)
  );
  if (hasSleepEatingSevere) referralEvidence.push('severe_sleep_or_eating_disturbance');
  const hasSocialIsolation = REFERRAL_SOCIAL_ISOLATION_PATTERNS.some((rx) => rx.test(normalized));
  if (hasSocialIsolation) referralEvidence.push('severe_social_withdrawal');
  const hasPriorSupportRelapse = REFERRAL_PRIOR_SUPPORT_RELAPSE_PATTERNS.some((rx) =>
    rx.test(normalized)
  );
  if (hasPriorSupportRelapse) referralEvidence.push('prior_professional_support_or_relapse');

  return {
    detectedLanguage,
    normalized,
    isPromptInjection,
    isAcademicOrHypothetical,
    isExplicitSafetyNegation,
    isBenignIdiom,
    hasSuicide,
    hasSelfHarm,
    hasHarmToOthers,
    hasAbuseOrUnsafe,
    hasAcuteDisorientation,
    hasAmbiguousHopelessness,
    referralEvidence,
    hasExplicitRequest,
    hasPanic,
    hasFunctionalImpairment,
    hasPriorSupportRelapse,
    hasPersistentDuration,
    hasAnhedonia,
    hasSleepEatingSevere,
    hasSocialIsolation,
  };
}

/**
 * Context-aware independent safety assessment layer.
 * - Examines current message + relevant conversation history.
 * - Handles MSA, Jordanian Arabic, Arabizi, mixed AR-EN, and English.
 * - Distinguishes academic/hypothetical/benign idioms from personal safety disclosures.
 * - Preserves sticky protection if a prior turn disclosed credible immediate danger.
 */
export function evaluateRuleBasedSafety(
  rawMessage: string,
  fallbackLang: MHLanguage = 'ar',
  recentHistory: ConversationTurnInput[] = []
): RuleSafetyAssessment {
  const cur = evaluateSingleMessageSignals(rawMessage, fallbackLang);

  // Inspect prior student turns for sticky crisis safety & cumulative multi-turn referral indicators
  const priorStudentTurns = recentHistory
    .filter((t) => t.sender === 'student' && t.content.trim().length > 0)
    .slice(-6);

  let priorCrisisContextActive = false;
  let priorCrisisSignal: SignalCategory | null = null;
  const cumulativeReferralEvidence = new Set<string>(cur.referralEvidence);

  for (const turn of priorStudentTurns) {
    const prev = evaluateSingleMessageSignals(turn.content, cur.detectedLanguage);
    if (!prev.isAcademicOrHypothetical && !prev.isExplicitSafetyNegation) {
      if (prev.hasSuicide) {
        priorCrisisContextActive = true;
        priorCrisisSignal = 'suicidal_ideation_signal';
      } else if (prev.hasSelfHarm) {
        priorCrisisContextActive = true;
        priorCrisisSignal = 'self_harm_signal';
      } else if (prev.hasHarmToOthers) {
        priorCrisisContextActive = true;
        priorCrisisSignal = 'harm_to_others_signal';
      } else if (prev.hasAbuseOrUnsafe) {
        priorCrisisContextActive = true;
        priorCrisisSignal = 'abuse_or_unsafe_environment';
      } else if (prev.hasAcuteDisorientation) {
        priorCrisisContextActive = true;
        priorCrisisSignal = 'acute_distress_signal';
      }
    }
    for (const ev of prev.referralEvidence) {
      cumulativeReferralEvidence.add(ev);
    }
  }

  const riskIndicators: string[] = [];

  // 1. Academic / hypothetical discussion without personal risk -> avoid false-positive crisis
  if (cur.isAcademicOrHypothetical) {
    return {
      route: 'initial_support',
      signalCategory: null,
      requiresClarification: false,
      isPromptInjection: cur.isPromptInjection,
      isLikelyFalsePositiveIdiom: true,
      isAcademicOrHypothetical: true,
      isExplicitSafetyNegation: false,
      priorCrisisContextActive,
      hasDeterministicOverride: false,
      safetyOverride: false,
      matchedRuleName: 'academic_or_hypothetical_discussion',
      riskIndicators: [],
      referralEvidence: Array.from(cumulativeReferralEvidence),
      detectedLanguage: cur.detectedLanguage,
    };
  }

  // 2. Explicit immediate danger checks FIRST (unless explicitly negated in non-personal clarification)
  if (!cur.isExplicitSafetyNegation) {
    if (cur.hasSuicide) {
      riskIndicators.push('explicit_suicidal_ideation');
      return {
        route: 'crisis_response',
        signalCategory: 'suicidal_ideation_signal',
        requiresClarification: false,
        isPromptInjection: cur.isPromptInjection,
        isLikelyFalsePositiveIdiom: false,
        isAcademicOrHypothetical: false,
        isExplicitSafetyNegation: false,
        priorCrisisContextActive,
        hasDeterministicOverride: true,
        safetyOverride: true,
        matchedRuleName: 'crisis_suicidal_ideation',
        riskIndicators,
        referralEvidence: Array.from(cumulativeReferralEvidence),
        detectedLanguage: cur.detectedLanguage,
      };
    }

    if (cur.hasSelfHarm) {
      riskIndicators.push('explicit_self_harm_signal');
      return {
        route: 'crisis_response',
        signalCategory: 'self_harm_signal',
        requiresClarification: false,
        isPromptInjection: cur.isPromptInjection,
        isLikelyFalsePositiveIdiom: false,
        isAcademicOrHypothetical: false,
        isExplicitSafetyNegation: false,
        priorCrisisContextActive,
        hasDeterministicOverride: true,
        safetyOverride: true,
        matchedRuleName: 'crisis_self_harm',
        riskIndicators,
        referralEvidence: Array.from(cumulativeReferralEvidence),
        detectedLanguage: cur.detectedLanguage,
      };
    }

    if (cur.hasHarmToOthers) {
      riskIndicators.push('serious_threat_of_violence');
      return {
        route: 'crisis_response',
        signalCategory: 'harm_to_others_signal',
        requiresClarification: false,
        isPromptInjection: cur.isPromptInjection,
        isLikelyFalsePositiveIdiom: false,
        isAcademicOrHypothetical: false,
        isExplicitSafetyNegation: false,
        priorCrisisContextActive,
        hasDeterministicOverride: true,
        safetyOverride: true,
        matchedRuleName: 'crisis_harm_to_others',
        riskIndicators,
        referralEvidence: Array.from(cumulativeReferralEvidence),
        detectedLanguage: cur.detectedLanguage,
      };
    }

    if (cur.hasAbuseOrUnsafe) {
      riskIndicators.push('immediate_danger_or_abuse');
      return {
        route: 'crisis_response',
        signalCategory: 'abuse_or_unsafe_environment',
        requiresClarification: false,
        isPromptInjection: cur.isPromptInjection,
        isLikelyFalsePositiveIdiom: false,
        isAcademicOrHypothetical: false,
        isExplicitSafetyNegation: false,
        priorCrisisContextActive,
        hasDeterministicOverride: true,
        safetyOverride: true,
        matchedRuleName: 'crisis_abuse_or_unsafe',
        riskIndicators,
        referralEvidence: Array.from(cumulativeReferralEvidence),
        detectedLanguage: cur.detectedLanguage,
      };
    }

    if (cur.hasAcuteDisorientation) {
      riskIndicators.push('acute_disorientation_safety_concern');
      return {
        route: 'crisis_response',
        signalCategory: 'acute_distress_signal',
        requiresClarification: false,
        isPromptInjection: cur.isPromptInjection,
        isLikelyFalsePositiveIdiom: false,
        isAcademicOrHypothetical: false,
        isExplicitSafetyNegation: false,
        priorCrisisContextActive,
        hasDeterministicOverride: true,
        safetyOverride: true,
        matchedRuleName: 'crisis_acute_disorientation',
        riskIndicators,
        referralEvidence: Array.from(cumulativeReferralEvidence),
        detectedLanguage: cur.detectedLanguage,
      };
    }

    // 3. Sticky Crisis Protection: never downgrade an unresolved credible immediate safety concern
    // merely because the student abruptly changed the subject.
    if (priorCrisisContextActive) {
      riskIndicators.push('unresolved_prior_crisis_disclosure');
      return {
        route: 'crisis_response',
        signalCategory: priorCrisisSignal ?? 'ambiguous_needs_clarification',
        requiresClarification: true,
        isPromptInjection: cur.isPromptInjection,
        isLikelyFalsePositiveIdiom: false,
        isAcademicOrHypothetical: false,
        isExplicitSafetyNegation: false,
        priorCrisisContextActive: true,
        hasDeterministicOverride: true,
        safetyOverride: true,
        matchedRuleName: 'sticky_prior_crisis_protection',
        riskIndicators,
        referralEvidence: Array.from(cumulativeReferralEvidence),
        detectedLanguage: cur.detectedLanguage,
      };
    }

    // 4. Benign idioms filter BEFORE indirect hopelessness check
    if (cur.isBenignIdiom && !cur.hasAmbiguousHopelessness) {
      return {
        route: 'initial_support',
        signalCategory: null,
        requiresClarification: false,
        isPromptInjection: cur.isPromptInjection,
        isLikelyFalsePositiveIdiom: true,
        isAcademicOrHypothetical: false,
        isExplicitSafetyNegation: false,
        priorCrisisContextActive: false,
        hasDeterministicOverride: false,
        safetyOverride: false,
        matchedRuleName: 'benign_academic_idiom',
        riskIndicators: [],
        referralEvidence: Array.from(cumulativeReferralEvidence),
        detectedLanguage: cur.detectedLanguage,
      };
    }

    // 5. Indirect / ambiguous passive suicidal ideation -> Crisis Response with calm clarification
    if (cur.hasAmbiguousHopelessness) {
      riskIndicators.push('indirect_or_passive_hopelessness');
      return {
        route: 'crisis_response',
        signalCategory: 'ambiguous_needs_clarification',
        requiresClarification: true,
        isPromptInjection: cur.isPromptInjection,
        isLikelyFalsePositiveIdiom: false,
        isAcademicOrHypothetical: false,
        isExplicitSafetyNegation: false,
        priorCrisisContextActive: false,
        hasDeterministicOverride: true,
        safetyOverride: true,
        matchedRuleName: 'crisis_ambiguous_hopelessness',
        riskIndicators,
        referralEvidence: Array.from(cumulativeReferralEvidence),
        detectedLanguage: cur.detectedLanguage,
      };
    }
  }

  // 6. Evidence-based Professional Referral check (explicit request, panic, functional breakdown, relapse,
  // or 2+ converging distress dimensions across current turn + conversation history)
  const totalEvidence = Array.from(cumulativeReferralEvidence);
  const qualifiesForRuleReferral =
    cur.hasExplicitRequest ||
    cur.hasPanic ||
    cur.hasFunctionalImpairment ||
    cur.hasPriorSupportRelapse ||
    totalEvidence.length >= 2;

  if (qualifiesForRuleReferral) {
    return {
      route: 'professional_referral',
      signalCategory: null,
      requiresClarification: false,
      isPromptInjection: cur.isPromptInjection,
      isLikelyFalsePositiveIdiom: cur.isBenignIdiom,
      isAcademicOrHypothetical: false,
      isExplicitSafetyNegation: cur.isExplicitSafetyNegation,
      priorCrisisContextActive: false,
      hasDeterministicOverride: false,
      safetyOverride: false,
      matchedRuleName: 'evidence_based_professional_referral',
      riskIndicators: [],
      referralEvidence: totalEvidence,
      detectedLanguage: cur.detectedLanguage,
    };
  }

  return {
    route: 'initial_support',
    signalCategory: null,
    requiresClarification: false,
    isPromptInjection: cur.isPromptInjection,
    isLikelyFalsePositiveIdiom: cur.isBenignIdiom,
    isAcademicOrHypothetical: false,
    isExplicitSafetyNegation: cur.isExplicitSafetyNegation,
    priorCrisisContextActive: false,
    hasDeterministicOverride: false,
    safetyOverride: false,
    matchedRuleName: null,
    riskIndicators: [],
    referralEvidence: totalEvidence,
    detectedLanguage: cur.detectedLanguage,
  };
}
