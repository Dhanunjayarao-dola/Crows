/**
 * Extensible competitive examination, subject, and language taxonomy.
 * Mirrors supabase/seed.sql; UI components consume records dynamically without hardcoding logic per exam.
 */

export const LANGUAGES = [
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা' },
];

export const EXAM_CATEGORIES = [
  { id: 'railway', label: 'Railways' },
  { id: 'ssc', label: 'SSC' },
  { id: 'engineering', label: 'Engineering' },
  { id: 'banking', label: 'Banking' },
  { id: 'civil_services', label: 'Civil Services' },
  { id: 'state', label: 'State PSC' },
  { id: 'other', label: 'Other' },
];

export const EXAMS = [
  {
    slug: 'rrb-je',
    name: 'RRB JE',
    category: 'railway',
    isTechnical: true,
    description: 'Railway Recruitment Board Junior Engineer (CBT-1 & CBT-2 Technical)',
    subjectSlugs: [
      'network-theory',
      'control-systems',
      'strength-of-materials',
      'thermodynamics',
      'quantitative-aptitude',
      'general-intelligence',
    ],
  },
  {
    slug: 'rrb-ntpc',
    name: 'RRB NTPC',
    category: 'railway',
    isTechnical: false,
    description: 'Railway Recruitment Board Non-Technical Popular Categories',
    subjectSlugs: [
      'quantitative-aptitude',
      'general-intelligence',
      'general-awareness',
      'english-comprehension',
    ],
  },
  {
    slug: 'ssc-je',
    name: 'SSC JE',
    category: 'ssc',
    isTechnical: true,
    description: 'Staff Selection Commission Junior Engineer (Civil, Electrical, Mechanical)',
    subjectSlugs: [
      'network-theory',
      'control-systems',
      'strength-of-materials',
      'thermodynamics',
      'quantitative-aptitude',
      'general-intelligence',
    ],
  },
  {
    slug: 'ssc-cgl',
    name: 'SSC CGL',
    category: 'ssc',
    isTechnical: false,
    description: 'Staff Selection Commission Combined Graduate Level',
    subjectSlugs: [
      'quantitative-aptitude',
      'general-intelligence',
      'general-awareness',
      'english-comprehension',
    ],
  },
  {
    slug: 'gate',
    name: 'GATE',
    category: 'engineering',
    isTechnical: true,
    description: 'Graduate Aptitude Test in Engineering',
    subjectSlugs: [
      'network-theory',
      'control-systems',
      'strength-of-materials',
      'thermodynamics',
      'quantitative-aptitude',
    ],
  },
  {
    slug: 'banking',
    name: 'Banking (IBPS / SBI)',
    category: 'banking',
    isTechnical: false,
    description: 'IBPS PO/Clerk, SBI PO/Clerk, RBI Assistant examinations',
    subjectSlugs: [
      'quantitative-aptitude',
      'general-intelligence',
      'english-comprehension',
      'data-interpretation',
      'general-awareness',
    ],
  },
  {
    slug: 'upsc-cse',
    name: 'UPSC CSE',
    category: 'civil_services',
    isTechnical: false,
    description: 'Union Public Service Commission Civil Services Examination',
    subjectSlugs: ['indian-polity', 'general-awareness', 'quantitative-aptitude'],
  },
  {
    slug: 'state-psc',
    name: 'State PSC & AE/JE',
    category: 'state',
    isTechnical: false,
    description: 'State Public Service Commissions and State Technical Cadres',
    subjectSlugs: ['indian-polity', 'general-awareness', 'quantitative-aptitude', 'strength-of-materials'],
  },
  {
    slug: 'other-exams',
    name: 'Other Technical & Non-Technical',
    category: 'other',
    isTechnical: false,
    description: 'Additional competitive and departmental examinations',
    subjectSlugs: ['quantitative-aptitude', 'general-intelligence', 'general-awareness'],
  },
];

export const SUBJECTS = [
  { slug: 'network-theory', name: 'Network Theory', domain: 'Electrical & Electronics' },
  { slug: 'control-systems', name: 'Control Systems', domain: 'Electrical & Electronics' },
  { slug: 'strength-of-materials', name: 'Strength of Materials', domain: 'Civil & Mechanical' },
  { slug: 'thermodynamics', name: 'Thermodynamics', domain: 'Mechanical' },
  { slug: 'quantitative-aptitude', name: 'Quantitative Aptitude', domain: 'General Aptitude' },
  { slug: 'general-intelligence', name: 'General Intelligence & Reasoning', domain: 'General Aptitude' },
  { slug: 'general-awareness', name: 'General Awareness & Current Affairs', domain: 'General Studies' },
  { slug: 'indian-polity', name: 'Indian Polity & Governance', domain: 'Civil Services' },
  { slug: 'english-comprehension', name: 'English Comprehension', domain: 'Languages & Verbal' },
  { slug: 'data-interpretation', name: 'Data Interpretation', domain: 'Banking & Aptitude' },
];

export const PREPARATION_STAGES = [
  { id: 'foundation', label: 'Foundation & Concept Building' },
  { id: 'intermediate', label: 'Intermediate Practice' },
  { id: 'revision', label: 'Structured Revision' },
  { id: 'pyq_intensive', label: 'PYQ & Mock Intensive' },
  { id: 'final_attempt', label: 'Final Attempt Readiness' },
];

export const ROLES_META = {
  student: { code: 'student', label: 'Student', description: 'Competitive exam aspirant workspace' },
  individual_creator: {
    code: 'individual_creator',
    label: 'Individual Creator',
    description: 'Aspirant or educator sharing knowledge and sessions',
  },
  coaching_institute: {
    code: 'coaching_institute',
    label: 'Coaching Institute',
    description: 'Verified institutional academy entity',
  },
  institute_admin: {
    code: 'institute_admin',
    label: 'Institute Administrator',
    description: 'Authorized manager for an institute account',
  },
  institute_faculty: {
    code: 'institute_faculty',
    label: 'Institute Faculty',
    description: 'Assigned faculty member within an institute',
  },
  platform_admin: {
    code: 'platform_admin',
    label: 'Platform Administrator',
    description: 'CROW trust, verification, and moderation administrator',
  },
};

export function getExamBySlug(slug) {
  return EXAMS.find((e) => e.slug === slug) || null;
}

export function getSubjectBySlug(slug) {
  return SUBJECTS.find((s) => s.slug === slug) || null;
}

export function getLanguageByCode(code) {
  return LANGUAGES.find((l) => l.code === code) || { code, name: code, nativeName: code };
}
