-- CROW Phase 1: Extensible Taxonomy & Clearly Fictional Development Seed Data
-- Note: Do NOT assume fictional creators or academies represent real production accounts.

insert into public.languages (code, name, native_name) values
  ('en', 'English', 'English'),
  ('hi', 'Hindi', 'हिन्दी'),
  ('te', 'Telugu', 'తెలుగు'),
  ('ta', 'Tamil', 'தமிழ்'),
  ('kn', 'Kannada', 'ಕನ್ನಡ'),
  ('mr', 'Marathi', 'मराठी'),
  ('bn', 'Bengali', 'বাংলা')
on conflict (code) do nothing;

insert into public.exams (slug, name, category, is_technical, description, sort_order) values
  ('rrb-je', 'RRB JE', 'railway', true, 'Railway Recruitment Board Junior Engineer (CBT-1 & CBT-2 Technical)', 10),
  ('rrb-ntpc', 'RRB NTPC', 'railway', false, 'Railway Recruitment Board Non-Technical Popular Categories', 20),
  ('ssc-je', 'SSC JE', 'ssc', true, 'Staff Selection Commission Junior Engineer (Civil, Electrical, Mechanical)', 30),
  ('ssc-cgl', 'SSC CGL', 'ssc', false, 'Staff Selection Commission Combined Graduate Level', 40),
  ('gate', 'GATE', 'engineering', true, 'Graduate Aptitude Test in Engineering', 50),
  ('banking', 'Banking (IBPS / SBI)', 'banking', false, 'IBPS PO/Clerk, SBI PO/Clerk, RBI Assistant examinations', 60),
  ('upsc-cse', 'UPSC CSE', 'civil_services', false, 'Union Public Service Commission Civil Services Examination', 70),
  ('state-psc', 'State PSC & AE/JE', 'state', false, 'State Public Service Commissions and State Technical Cadres', 80),
  ('other-exams', 'Other Technical & Non-Technical', 'other', false, 'Additional competitive and departmental examinations', 90)
on conflict (slug) do nothing;

insert into public.subjects (slug, name, domain) values
  ('network-theory', 'Network Theory', 'Electrical & Electronics'),
  ('control-systems', 'Control Systems', 'Electrical & Electronics'),
  ('strength-of-materials', 'Strength of Materials', 'Civil & Mechanical'),
  ('thermodynamics', 'Thermodynamics', 'Mechanical'),
  ('quantitative-aptitude', 'Quantitative Aptitude', 'General Aptitude'),
  ('general-intelligence', 'General Intelligence & Reasoning', 'General Aptitude'),
  ('general-awareness', 'General Awareness & Current Affairs', 'General Studies'),
  ('indian-polity', 'Indian Polity & Governance', 'Civil Services'),
  ('english-comprehension', 'English Comprehension', 'Languages & Verbal'),
  ('data-interpretation', 'Data Interpretation', 'Banking & Aptitude')
on conflict (slug) do nothing;

-- Map core exam-subject relationships dynamically
insert into public.exam_subjects (exam_id, subject_id)
select e.id, s.id
from public.exams e
join public.subjects s on (
  (e.slug in ('rrb-je', 'ssc-je', 'gate') and s.slug in ('network-theory', 'control-systems', 'strength-of-materials', 'thermodynamics', 'quantitative-aptitude', 'general-intelligence'))
  or (e.slug in ('rrb-ntpc', 'ssc-cgl') and s.slug in ('quantitative-aptitude', 'general-intelligence', 'general-awareness', 'english-comprehension'))
  or (e.slug = 'banking' and s.slug in ('quantitative-aptitude', 'general-intelligence', 'english-comprehension', 'data-interpretation', 'general-awareness'))
  or (e.slug in ('upsc-cse', 'state-psc') and s.slug in ('indian-polity', 'general-awareness', 'quantitative-aptitude'))
)
on conflict do nothing;
