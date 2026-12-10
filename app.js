/* ==========================================================================
   Vetpanion — app.js
   Front-end prototype with realistic sample records. Data lives in memory
   (it resets on reload); only the theme and sidebar choice are remembered.

   Sections
   0. Config + helpers      1. Sample data          2. Data helpers
   3. UI building blocks    4. Views (seven pages)    5. Dialogs + forms
   6. Router + shell        7. Events + start-up
   ========================================================================== */
(() => {
'use strict';

/* 0. CONFIG + HELPERS ===================================================== */
const CURRENCY = '$';                       // change once here to switch currency everywhere
const CLINIC_NAME = 'Harbourview Animal Clinic';
const SIGNED_IN_ID = 's1';                  // staff member shown in the profile control
const HOUR_PX = 80;                         // calendar height of one hour

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => CURRENCY + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money0 = (n) => CURRENCY + Math.round(n).toLocaleString('en-US');
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const fileSize = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

// Dates are handled as local-midnight Date objects and 'YYYY-MM-DD' strings.
const DAY_MS = 86400000;
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const TODAY = startOfDay(new Date());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const diffDays = (a, b) => Math.round((startOfDay(a) - startOfDay(b)) / DAY_MS);
const fmtDate = (d, o = { month: 'short', day: 'numeric' }) => d.toLocaleDateString('en-US', o);
const fmtShort = (s) => fmtDate(parseISO(s));
const fmtFull = (s) => fmtDate(parseISO(s), { month: 'short', day: 'numeric', year: 'numeric' });
const weekStart = (d) => addDays(d, -((d.getDay() + 6) % 7));   // weeks start on Monday
const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const fromMin = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const fmtTime = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`; };
const hourLabel = (h) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;
const relDay = (s) => {
  const n = diffDays(parseISO(s), TODAY);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  return fmtDate(parseISO(s), { weekday: 'short', month: 'short', day: 'numeric' });
};
const initials = (name) => {
  const p = name.replace(/^Dr\.\s*/, '').split(/\s+/).filter(Boolean);
  return ((p[0]?.[0] || '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
};
const dueText = (n) => (n < 0 ? `Overdue by ${plural(-n, 'day')}` : n === 0 ? 'Due today' : n === 1 ? 'Due tomorrow' : `Due in ${n} days`);

// Small seeded random generator so the sample calendar looks the same on every load.
const mulberry32 = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hashStr = (s) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

// Browser-local preferences (theme + sidebar). Wrapped because storage can be blocked.
const pref = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } },
};

/* 1. SAMPLE DATA ========================================================== */
const CONTACT = {
  phone: { label: 'Phone', icon: 'phone', verb: 'phone' },
  email: { label: 'Email', icon: 'mail', verb: 'email' },
  whatsapp: { label: 'WhatsApp', icon: 'chat', verb: 'WhatsApp' },
};

// days: JS weekday numbers (0 = Sunday). absences/leave are day offsets from today.
const STAFF = [
  { id: 's1', name: 'Dr. Layla Haddad', role: 'Lead veterinarian', specialty: 'General practice', vet: true, days: [1, 2, 3, 4, 5], start: '08:00', end: '16:00', absences: [], leave: [], note: 'Clinic owner. Leads the Friday surgery list.' },
  { id: 's2', name: 'Dr. Omar Rahman', role: 'Veterinarian', specialty: 'Orthopedics', vet: true, days: [2, 3, 4, 5, 6], start: '09:00', end: '17:00', absences: [-12], leave: [9, 10, 11], note: 'Joint and fracture surgery on Wednesdays.' },
  { id: 's3', name: 'Dr. Hannah Becker', role: 'Veterinarian', specialty: 'Cardiology', vet: true, days: [1, 3, 4], start: '10:00', end: '18:00', absences: [-9, -2], leave: [], note: 'Echocardiography clinic every Thursday.' },
  { id: 's4', name: 'Dr. Samir Aziz', role: 'Visiting veterinarian', specialty: 'Ophthalmology', vet: true, days: [2, 5], start: '08:00', end: '14:00', absences: [], leave: [], note: 'Eye clinic on Tuesdays and Fridays only.' },
  { id: 's5', name: 'Nora Whitfield', role: 'Veterinary nurse', specialty: 'Anesthesia and surgical nursing', vet: false, days: [1, 2, 3, 4, 5], start: '08:00', end: '16:00', absences: [-5], leave: [], note: 'Monitors overnight inpatients.' },
  { id: 's6', name: 'Karim Mostafa', role: 'Veterinary technician', specialty: 'Laboratory and imaging', vet: false, days: [1, 2, 3, 4, 5], start: '08:00', end: '16:00', absences: [0, -14], leave: [], note: 'Runs the in-house lab and X-ray room.' },
  { id: 's7', name: 'Elena Petrova', role: 'Receptionist', specialty: 'Front desk and billing', vet: false, days: [1, 2, 3, 4, 5, 6], start: '07:30', end: '15:30', absences: [], leave: [3, 4], note: 'Handles reminders and client calls.' },
];

const CLIENTS = [
  { id: 'c1', name: 'Priya Raman', phone: '+1 (555) 010-0142', email: 'priya.raman@example.com', contact: 'whatsapp', since: 1180 },
  { id: 'c2', name: 'Marcus Oyelaran', phone: '+1 (555) 010-0177', email: 'marcus.oyelaran@example.com', contact: 'phone', since: 2400 },
  { id: 'c3', name: 'Sofia Alvarez', phone: '+1 (555) 010-0121', email: 'sofia.alvarez@example.com', contact: 'email', since: 900 },
  { id: 'c4', name: 'Daniel Whitaker', phone: '+1 (555) 010-0163', email: 'd.whitaker@example.com', contact: 'phone', since: 1500 },
  { id: 'c5', name: 'Mei Lin Zhou', phone: '+1 (555) 010-0108', email: 'meilin.zhou@example.com', contact: 'whatsapp', since: 3100 },
  { id: 'c6', name: 'Tariq Mansour', phone: '+1 (555) 010-0190', email: 'tariq.mansour@example.com', contact: 'email', since: 760 },
  { id: 'c7', name: "Hannah O'Neill", phone: '+1 (555) 010-0135', email: 'hannah.oneill@example.com', contact: 'whatsapp', since: 2050 },
  { id: 'c8', name: 'Jonas Lindqvist', phone: '+1 (555) 010-0154', email: 'jonas.lindqvist@example.com', contact: 'email', since: 640 },
  { id: 'c9', name: 'Aisha Bello', phone: '+1 (555) 010-0116', email: 'aisha.bello@example.com', contact: 'phone', since: 120 },
  { id: 'c10', name: 'Rebecca Stone', phone: '+1 (555) 010-0183', email: 'rebecca.stone@example.com', contact: 'email', since: 4200 },
  { id: 'c11', name: 'Victor Castellano', phone: '+1 (555) 010-0149', email: 'victor.castellano@example.com', contact: 'whatsapp', since: 1330 },
  { id: 'c12', name: 'Yuki Tanaka', phone: '+1 (555) 010-0172', email: 'yuki.tanaka@example.com', contact: 'phone', since: 2780 },
];

// age is in years (decimal). allergies/chronic hold the specific condition text.
const PETS = [
  { id: 'p1', name: 'Biscuit', species: 'Dog', breed: 'Labrador Retriever', sex: 'Male, neutered', age: 6, weight: 31.5, blood: 'DEA 1.1 positive', allergies: ['Chicken protein (itchy skin, ear infections)'], chronic: ['Hip dysplasia, grade 2'], owner: 'c1' },
  { id: 'p2', name: 'Miso', species: 'Cat', breed: 'Domestic Shorthair', sex: 'Female, spayed', age: 4, weight: 4.2, blood: 'Type A', allergies: [], chronic: [], owner: 'c1' },
  { id: 'p3', name: 'Atlas', species: 'Dog', breed: 'German Shepherd', sex: 'Male, neutered', age: 9, weight: 36, blood: 'DEA 1.1 negative', allergies: ['Penicillin (facial swelling)'], chronic: ['Degenerative myelopathy, early stage'], owner: 'c2' },
  { id: 'p4', name: 'Luna', species: 'Cat', breed: 'Maine Coon', sex: 'Female, spayed', age: 7, weight: 6.1, blood: 'Type A', allergies: [], chronic: ['Hypertrophic cardiomyopathy, stage B1'], owner: 'c3' },
  { id: 'p5', name: 'Pepper', species: 'Dog', breed: 'Border Collie', sex: 'Female, spayed', age: 3, weight: 18.2, blood: null, allergies: ['Grass pollen (seasonal paw licking)'], chronic: [], owner: 'c3' },
  { id: 'p6', name: 'Bruno', species: 'Dog', breed: 'French Bulldog', sex: 'Male, neutered', age: 5, weight: 12.8, blood: null, allergies: ['Beef (stomach upset)'], chronic: ['Brachycephalic airway syndrome'], owner: 'c4' },
  { id: 'p7', name: 'Cleo', species: 'Cat', breed: 'Siamese', sex: 'Female, spayed', age: 11, weight: 3.9, blood: 'Type B', allergies: [], chronic: ['Chronic kidney disease, IRIS stage 2'], owner: 'c5' },
  { id: 'p8', name: 'Mochi', species: 'Cat', breed: 'Ragdoll', sex: 'Male, neutered', age: 2, weight: 5.4, blood: 'Type A', allergies: [], chronic: [], owner: 'c5' },
  { id: 'p9', name: 'Zeus', species: 'Dog', breed: 'Rottweiler', sex: 'Male, neutered', age: 7, weight: 46, blood: null, allergies: [], chronic: ['Osteoarthritis in both elbows'], owner: 'c6' },
  { id: 'p10', name: 'Poppy', species: 'Dog', breed: 'Cavalier King Charles Spaniel', sex: 'Female, spayed', age: 8, weight: 9.1, blood: null, allergies: ['Sulfonamide antibiotics (skin rash)'], chronic: ['Mitral valve disease, stage B2'], owner: 'c7' },
  { id: 'p11', name: 'Oliver', species: 'Cat', breed: 'British Shorthair', sex: 'Male, neutered', age: 5, weight: 5.9, blood: 'Type A', allergies: [], chronic: ['Feline idiopathic cystitis'], owner: 'c8' },
  { id: 'p12', name: 'Daisy', species: 'Dog', breed: 'Golden Retriever', sex: 'Female, spayed', age: 1.5, weight: 24, blood: null, allergies: [], chronic: [], owner: 'c9' },
  { id: 'p13', name: 'Simba', species: 'Cat', breed: 'Domestic Longhair', sex: 'Male, neutered', age: 13, weight: 4.8, blood: 'Type A', allergies: [], chronic: ['Hyperthyroidism, on methimazole'], owner: 'c10' },
  { id: 'p14', name: 'Rocky', species: 'Dog', breed: 'Boxer', sex: 'Male, neutered', age: 4, weight: 29, blood: null, allergies: ['Flea saliva (dermatitis)'], chronic: [], owner: 'c11' },
  { id: 'p15', name: 'Nala', species: 'Cat', breed: 'Bengal', sex: 'Female, spayed', age: 3, weight: 4.4, blood: null, allergies: [], chronic: [], owner: 'c11' },
  { id: 'p16', name: 'Charlie', species: 'Dog', breed: 'Beagle', sex: 'Male, neutered', age: 10, weight: 13.6, blood: 'DEA 1.1 negative', allergies: [], chronic: ['Diabetes mellitus, insulin-dependent'], owner: 'c12' },
  { id: 'p17', name: 'Willow', species: 'Dog', breed: 'Dachshund', sex: 'Female, spayed', age: 6, weight: 7.8, blood: null, allergies: [], chronic: ['Intervertebral disc disease (previous flare-up)'], owner: 'c8' },
  { id: 'p18', name: 'Ginger', species: 'Cat', breed: 'Abyssinian', sex: 'Female, spayed', age: 1, weight: 3.3, blood: null, allergies: [], chronic: [], owner: 'c6' },
];

// Visit tuple: [daysAgo, reason, outcome, clinicianId, meds]
// Med tuple:   [name, dose, courseDays, refillInDays?]  (courseDays 0 = ongoing, refill date shown instead)
// Vaccine:     [name, givenDaysAgo, nextDueInDays]
const HISTORY = {
  p1: { v: [[9, 'Limping after walks', 'Pain on hip extension. X-rays confirm grade 2 hip dysplasia. Weight plan and joint support started.', 's2', [['Meloxicam oral suspension', '1.5 mL once daily with food', 10], ['Joint support chews', '1 chew daily', 0, 21]]], [140, 'Ear infection', 'Yeast infection in both ears, flared by chicken-based treats. Ears cleaned and medicated.', 's1', [['Ear ointment', '5 drops twice daily', 10]]], [330, 'Annual wellness exam', 'Healthy overall. Mild tartar. Diet advice given.', 's1', []]],
    vac: [['Rabies', 353, 12], ['DHPP', 353, 12], ['Bordetella', 100, 265]] },
  p2: { v: [[60, 'Vomiting for two days', 'Mild gastritis, no sign of a blockage. Settled with anti-nausea medication and a bland diet.', 's1', [['Maropitant', '4 mg tablet once daily', 3]]], [363, 'Annual wellness exam', 'Healthy. Weight stable.', 's1', []]],
    vac: [['FVRCP', 363, 2], ['Rabies', 363, 2]] },
  p3: { v: [[21, 'Weakness in the back legs', 'Scuffing paws and a slow gait. Neurology exam fits early degenerative myelopathy. Physiotherapy plan agreed.', 's2', [['Gabapentin 100 mg', '1 capsule twice daily', 0, 12]]], [120, 'Reaction to antibiotics', 'Facial swelling after a penicillin-class tablet from another clinic. Antihistamine given and allergy recorded.', 's1', [['Diphenhydramine', '25 mg, single dose', 1]]], [300, 'Annual wellness exam', 'Mild arthritis. Dental grade 1.', 's1', []]],
    vac: [['Rabies', 300, 65], ['DHPP', 300, 65], ['Leptospirosis', 373, -8]] },
  p4: { v: [[30, 'Heart murmur recheck', 'Echocardiogram shows mild hypertrophic cardiomyopathy, stage B1. No signs of heart failure. Recheck in six months.', 's3', [['Atenolol 6.25 mg', 'Half a tablet once daily', 0, 18]]], [200, 'Annual wellness exam', 'Grade II/VI murmur heard. Referred for an echocardiogram.', 's1', []]],
    vac: [['FVRCP', 200, 165], ['Rabies', 200, 165]] },
  p5: { v: [[75, 'Itchy paws', 'Seasonal pollen allergy. Medicated wipes and an antihistamine trial started.', 's1', [['Cetirizine 10 mg', '1 tablet once daily', 14]]], [260, 'Annual wellness exam', 'Healthy and active.', 's1', []]],
    vac: [['Rabies', 260, 105], ['DHPP', 260, 105], ['Bordetella', 370, -5]] },
  p6: { v: [[0, 'Dental scaling and polish', 'Grade 2 gingivitis. Two loose premolars removed under anesthesia. Recovered well.', 's2', [['Meloxicam', '0.5 mL once daily', 3], ['Amoxicillin-clavulanate', '1 tablet twice daily', 7]]], [3, 'Noisy breathing in warm weather', 'Narrow nostrils and a long soft palate. Airway surgery discussed; weight loss advised.', 's1', []], [88, 'Upset stomach after treats', 'Beef intolerance confirmed. Switched to a hydrolysed protein diet.', 's1', [['Probiotic paste', '1 cm once daily', 7]]]],
    vac: [['Rabies', 200, 165], ['DHPP', 200, 165]] },
  p7: { v: [[12, 'Increased thirst', 'Blood and urine tests show chronic kidney disease, IRIS stage 2. Kidney diet and fluids discussed.', 's1', [['Prescription kidney diet', 'Feed exclusively', 0, 20], ['Benazepril 2.5 mg', '1 tablet once daily', 0, 20]]], [190, 'Annual wellness exam', 'Weight down 0.3 kg. Dental disease grade 2.', 's1', []]],
    vac: [['FVRCP', 190, 175], ['Rabies', 190, 175]] },
  p8: { v: [[20, 'Flea treatment follow-up', 'Flea burden cleared. Monthly prevention continues.', 's1', [['Flea and tick prevention', '1 dose monthly', 0, 10]]], [170, 'Annual wellness exam', 'Healthy.', 's1', []]],
    vac: [['FVRCP', 170, 195], ['Rabies', 170, 195]] },
  p9: { v: [[42, 'Front-leg lameness', 'Elbow osteoarthritis on X-rays. Anti-inflammatory course and physiotherapy started.', 's2', [['Carprofen 100 mg', '1 tablet twice daily with food', 30], ['Fish oil', '1 capsule daily', 0, 25]]], [210, 'Annual wellness exam', 'Healthy. Weight 2 kg above target.', 's1', []]],
    vac: [['Rabies', 210, 155], ['DHPP', 210, 155], ['Bordetella', 210, 155]] },
  p10: { v: [[25, 'Cough at night', 'Mitral valve disease has progressed to stage B2. Echo shows an enlarged left atrium. Heart medication started.', 's3', [['Pimobendan 1.25 mg', '1 capsule twice daily', 0, 15]]], [130, 'Skin rash', 'Rash after a sulfonamide antibiotic. Drug stopped and allergy recorded.', 's1', [['Prednisolone 5 mg', 'Once daily, tapering', 7]]]],
    vac: [['Rabies', 345, 20], ['DHPP', 345, 20]] },
  p11: { v: [[18, 'Straining to urinate', 'Cystitis flare. Pain relief, urinary diet and extra water bowls advised.', 's1', [['Buprenorphine', '0.2 mL under the tongue twice daily', 3], ['Urinary care diet', 'Feed exclusively', 0, 28]]], [250, 'Annual wellness exam', 'Healthy. Mild gingivitis.', 's1', []]],
    vac: [['FVRCP', 250, 115], ['Rabies', 250, 115]] },
  p12: { v: [[22, 'Puppy booster visit', 'Healthy and growing well. Vaccines updated. Neutering discussed.', 's1', []], [95, 'Spay surgery', 'Routine spay. Recovered well.', 's2', [['Meloxicam', '0.4 mL once daily', 3]]]],
    vac: [['DHPP', 22, 343], ['Rabies', 22, 343], ['Bordetella', 356, 9]] },
  p13: { v: [[8, 'Thyroid recheck', 'T4 is in range on the current dose. Weight stable at 4.8 kg.', 's1', [['Methimazole 2.5 mg', '1 tablet twice daily', 0, 24]]], [170, 'Weight loss and big appetite', 'Hyperthyroidism confirmed on a blood test. Methimazole started.', 's1', []]],
    vac: [['FVRCP', 361, 4], ['Rabies', 300, 65]] },
  p14: { v: [[0, 'Skin consult', 'Flea allergy dermatitis with hot spots on both flanks.', 's1', [['Oclacitinib 5.4 mg', '1 tablet twice daily', 14], ['Medicated shampoo', 'Lather and rinse twice weekly', 28]]], [180, 'Annual wellness exam', 'Healthy.', 's1', []]],
    vac: [['Rabies', 180, 185], ['DHPP', 180, 185]] },
  p15: { v: [[210, 'Annual wellness exam', 'Healthy and active.', 's1', []]],
    vac: [['FVRCP', 210, 155], ['Rabies', 210, 155]] },
  p16: { v: [[7, 'Glucose curve', 'Good control on the current insulin dose. Keep the twice-daily routine.', 's1', [['Insulin glargine', '6 units twice daily', 0, 14]]], [100, 'Cataract check', 'Early lens changes. No loss of vision.', 's4', []]],
    vac: [['Rabies', 250, 115], ['DHPP', 250, 115]] },
  p17: { v: [[55, 'Back pain episode', 'Disc flare-up, grade 2. Cage rest and pain relief; improved within five days.', 's2', [['Gabapentin 50 mg', 'Twice daily', 10], ['Prednisolone 2.5 mg', 'Once daily', 5]]], [300, 'Annual wellness exam', 'Healthy. Keep weight under 8 kg.', 's1', []]],
    vac: [['Rabies', 300, 65], ['DHPP', 300, 65]] },
  p18: { v: [[45, 'Kitten wellness exam', 'Healthy. Microchip registered.', 's1', []]],
    vac: [['FVRCP', 45, 320], ['Rabies', 45, 320]] },
};

// Convert the compact tuples into full records on the pet objects.
PETS.forEach((p) => {
  const h = HISTORY[p.id] || { v: [], vac: [] };
  p.born = iso(addDays(TODAY, -Math.round(p.age * 365.25)));
  p.visits = h.v.map(([ago, reason, outcome, vet, meds]) => ({
    date: iso(addDays(TODAY, -ago)), reason, outcome, vetId: vet,
    meds: meds.map(([name, dose, days, refill]) => ({ name, dose, days, refill: refill === undefined ? null : iso(addDays(TODAY, refill)) })),
  }));
  p.vaccines = h.vac.map(([name, given, next]) => ({ name, given: iso(addDays(TODAY, -given)), due: iso(addDays(TODAY, next)) }));
});

// Diagnostic techniques: lab tests and diagnostic imaging.
// Tuple: [daysAgo, category, type, name, findings, diagnosis]
const DIAG_LABEL = { lab: 'Lab tests', imaging: 'Diagnostic imaging' };
const DIAG_TYPES = { lab: ['Hematology', 'Biochemistry', 'Histopathology', 'Other lab test'], imaging: ['X-ray', 'Ultrasound', 'CT', 'MRI', 'Other imaging'] };
const DIAGNOSTICS = {
  p1: [[9, 'imaging', 'X-ray', 'Pelvis, ventrodorsal view', 'Shallow acetabula with reduced femoral head coverage on both sides. Early osteophytes on the left hip.', 'Hip dysplasia, grade 2']],
  p4: [[30, 'imaging', 'Ultrasound', 'Echocardiogram', 'Mild thickening of the left ventricular wall. Left atrium normal in size. No pericardial effusion.', 'Hypertrophic cardiomyopathy, stage B1']],
  p7: [[12, 'lab', 'Biochemistry', 'Kidney panel', 'Creatinine 2.3 mg/dL and SDMA raised. Urine specific gravity 1.022.', 'Chronic kidney disease, IRIS stage 2'],
       [12, 'lab', 'Hematology', 'Complete blood count', 'Mild non-regenerative anemia (PCV 29%). White cells normal.', 'Anemia of chronic disease']],
  p9: [[42, 'imaging', 'X-ray', 'Both elbows, mediolateral and craniocaudal views', 'Osteophytes and narrowed joint spaces at both elbows.', 'Elbow osteoarthritis']],
  p10: [[25, 'imaging', 'X-ray', 'Chest, lateral and ventrodorsal views', 'Enlarged left atrium with mild pulmonary venous congestion.', 'Mitral valve disease, stage B2']],
  p13: [[8, 'lab', 'Biochemistry', 'Total T4', 'T4 1.9 µg/dL, inside the target range on the current dose.', 'Hyperthyroidism, well controlled']],
};
PETS.forEach((p) => {
  p.diagnostics = (DIAGNOSTICS[p.id] || []).map(([ago, category, type, name, findings, diagnosis], i) => ({
    id: `${p.id}-d${i + 1}`, category, type, name, date: iso(addDays(TODAY, -ago)), findings, diagnosis, file: null,
  }));
});

/* Appointments: today and tomorrow are hand-written; other days are generated with a seeded RNG. */
const APPT_TYPES = [
  ['Wellness exam', 30], ['Vaccination', 20], ['Dental cleaning', 60], ['Follow-up visit', 30],
  ['Skin consult', 30], ['Lab results review', 20], ['Spay or neuter', 90], ['Orthopedic recheck', 45],
  ['Cardiology recheck', 45], ['Eye exam', 30], ['Sick pet visit', 30],
];
const SPECIALTY_VET = { 'Orthopedic recheck': 's2', 'Cardiology recheck': 's3', 'Eye exam': 's4' };
const WORKING_VETS = ['s1', 's2', 's3', 's4'];

function vetFor(type, date) {
  const wd = date.getDay();
  const onDuty = (id) => STAFF.find((s) => s.id === id).days.includes(wd);
  const preferred = SPECIALTY_VET[type];
  if (preferred && onDuty(preferred)) return preferred;
  return WORKING_VETS.find((id) => onDuty(id) && (id === 's1' || !SPECIALTY_VET[type])) || 's1';
}

const APPTS = [];
let apptSeq = 0;
const addAppt = (date, start, dur, petId, type, vetId, status, notes = '') => {
  APPTS.push({ id: 'a' + (++apptSeq), date, start, dur, petId, type, vetId, status, notes });
};

(function seedAppointments() {
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const todayIso = iso(TODAY);
  // Today: status follows the clock so the dashboard always shows a realistic mix.
  [['08:30', 30, 'p2', 'Wellness exam'], ['09:15', 45, 'p9', 'Orthopedic recheck'], ['10:30', 30, 'p14', 'Skin consult'], ['11:15', 60, 'p6', 'Dental cleaning'],
   ['13:00', 30, 'p13', 'Follow-up visit'], ['14:30', 45, 'p4', 'Cardiology recheck'], ['16:00', 30, 'p12', 'Vaccination'], ['17:15', 20, 'p7', 'Lab results review']]
    .forEach(([start, dur, pet, type], i, all) => {
      const s = toMin(start); const e = s + dur;
      let status = e <= nowMin ? 'completed' : s <= nowMin + 20 ? 'checked-in' : 'confirmed';
      if (i === all.length - 1 && status === 'confirmed') status = 'unconfirmed';
      addAppt(todayIso, start, dur, pet, type, vetFor(type, TODAY), status);
    });
  // A future demo appointment gives the clinic team a safe way to try Start visit.
  const demoMinutes = Math.ceil((nowMin + 45) / 15) * 15;
  const demoToday = demoMinutes <= 23 * 60 + 30;
  const demoDate = demoToday ? TODAY : addDays(TODAY, 1);
  const demoTime = demoToday ? fromMin(demoMinutes) : '09:00';
  addAppt(iso(demoDate), demoTime, 30, 'p1', 'Follow-up visit', vetFor('Follow-up visit', demoDate), 'confirmed', 'Demo appointment · Start visit to try the workflow.');
  // Tomorrow
  const tmr = addDays(TODAY, 1);
  addAppt(iso(tmr), '09:00', 45, 'p10', 'Cardiology recheck', vetFor('Cardiology recheck', tmr), 'unconfirmed');
  addAppt(iso(tmr), '10:30', 30, 'p1', 'Follow-up visit', vetFor('Follow-up visit', tmr), 'confirmed');
  addAppt(iso(tmr), '14:00', 20, 'p5', 'Vaccination', vetFor('Vaccination', tmr), 'unconfirmed');
  addAppt(iso(tmr), '15:15', 30, 'p15', 'Wellness exam', vetFor('Wellness exam', tmr), 'confirmed');
  // Out-of-hours emergencies, so the 24-hour calendar has something to show.
  addAppt(iso(addDays(TODAY, -1)), '23:10', 60, 'p14', 'Emergency visit', 's1', 'completed', 'Ate a sock. X-ray and observation overnight.');
  addAppt(iso(addDays(TODAY, -4)), '02:15', 90, 'p6', 'Emergency visit', 's1', 'completed', 'Breathing trouble in the heat. Oxygen and cooling.');
  addAppt(iso(addDays(TODAY, 3)), '07:00', 30, 'p16', 'Glucose curve', 's1', 'confirmed', 'Early start so insulin timing stays on schedule.');

  // Generated days
  const rng = mulberry32(2026);
  for (let off = -35; off <= 35; off++) {
    if (off === 0 || off === 1) continue;
    const date = addDays(TODAY, off);
    const wd = date.getDay();
    const count = wd === 0 ? 0 : wd === 6 ? 2 : 4 + Math.floor(rng() * 3);
    const taken = [];
    for (let i = 0, tries = 0; i < count && tries < 40; tries++) {
      const [type, dur] = APPT_TYPES[Math.floor(rng() * APPT_TYPES.length)];
      const start = 8 * 60 + Math.floor(rng() * 40) * 15;          // 8:00 AM to 5:45 PM
      if (start + dur > 18 * 60) continue;
      if (taken.some(([s, e]) => start < e + 10 && start + dur > s - 10)) continue;
      taken.push([start, start + dur]);
      i++;
      const pet = PETS[Math.floor(rng() * PETS.length)];
      let status;
      if (off < 0) status = rng() < 0.9 ? 'completed' : 'cancelled';
      else status = off <= 7 && rng() < 0.2 ? 'unconfirmed' : 'confirmed';
      addAppt(iso(date), fromMin(start), dur, pet.id, type, vetFor(type, date), status);
    }
  }
})();

/* Invoices: line items are { desc, price, qty } and total = price × qty (qty defaults to 1). */
const INVOICES = [];
(function seedInvoices() {
  const add = (num, client, pet, ago, due, paid, items) => INVOICES.push({
    id: 'INV-' + num, clientId: client, petId: pet, date: iso(addDays(TODAY, -ago)), due: iso(addDays(TODAY, due)),
    paidOn: paid ? iso(addDays(TODAY, -ago)) : null, sentVia: CLIENTS.find((c) => c.id === client).contact,
    items: items.map(([desc, price, qty]) => ({ desc, price, qty: qty || 1 })),
  });
  add(1061, 'c4', 'p6', 0, 14, true, [['Dental scaling and polish', 220], ['Anesthesia and monitoring', 65], ['Tooth extraction (2)', 80, 2]]);
  add(1060, 'c1', 'p2', 0, 14, true, [['Wellness exam', 58], ['FVRCP vaccine', 34], ['Rabies vaccine', 28]]);
  add(1059, 'c11', 'p14', 0, 14, true, [['Skin consult', 62], ['Medicated shampoo', 24], ['Oclacitinib 5.4 mg tablets', 2.1, 14]]);
  add(1058, 'c2', 'p3', 1, 13, true, [['Neurology consult', 95], ['Gabapentin 100 mg capsules', 0.6, 30]]);
  add(1057, 'c7', 'p10', 1, 13, true, [['Cardiology recheck', 120], ['Pimobendan 1.25 mg capsules', 1.4, 30]]);
  add(1056, 'c9', 'p12', 2, 12, true, [['Puppy booster visit', 45], ['DHPP vaccine', 34]]);
  add(1055, 'c6', 'p9', 2, 12, false, [['Orthopedic recheck', 85], ['Carprofen 100 mg tablets', 0.9, 60], ['Fish oil capsules', 0.35, 60]]);
  add(1054, 'c3', 'p4', 3, 11, true, [['Cardiology exam', 140], ['Atenolol 6.25 mg tablets', 0.5, 30]]);
  add(1053, 'c10', 'p13', 4, 10, false, [['Thyroid panel (T4)', 85], ['Methimazole 2.5 mg tablets', 0.45, 60]]);
  add(1052, 'c8', 'p11', 5, 9, true, [['Sick pet visit', 58], ['Urinary care diet, 1.5 kg bag', 24.5]]);
  add(1051, 'c12', 'p16', 6, 8, true, [['Glucose curve', 110], ['Insulin glargine, 10 mL vial', 78]]);
  add(1050, 'c5', 'p7', 7, 7, false, [['Blood and urine panel', 160], ['Prescription kidney diet, 2 kg', 36]]);
  add(1049, 'c8', 'p17', 9, 5, true, [['Back pain consult', 72], ['Gabapentin 50 mg capsules', 0.5, 20]]);
  add(1044, 'c3', 'p5', 19, -5, false, [['Skin consult', 62], ['Cetirizine 10 mg tablets', 0.4, 85]]);
  add(1041, 'c4', 'p6', 24, -10, false, [['Airway assessment', 96], ['Sedation', 90]]);
  add(1038, 'c12', 'p16', 31, -17, false, [['Cataract check', 85], ['Eye drops, 10 mL', 24], ['Fructosamine test', 136]]);
})();

// Sample entries make the reminders workspace easy to preview.
const REMINDERS = [];
const reminderSendDate = (eventDate, timing) => iso(addDays(parseISO(eventDate), timing === 'day-before' ? -1 : 0));
const reminderStatus = (r) => r.sentOn ? 'Sent' : r.sendDate < iso(TODAY) ? 'Overdue' : r.sendDate === iso(TODAY) ? 'Due today' : 'Scheduled';
[
  { petId: 'p1', title: 'Wellness follow-up', eventDate: iso(addDays(TODAY, 2)), timing: 'day-before', note: 'Please bring the current medication list.' },
  { petId: 'p5', title: 'Vaccine booster', eventDate: iso(addDays(TODAY, 1)), timing: 'same-day', note: 'A short booster visit is due.' },
].forEach((entry, index) => {
  const pet = PETS.find((p) => p.id === entry.petId);
  REMINDERS.push({ id: 'r' + (index + 1), clientId: pet.owner, ...entry, sendDate: reminderSendDate(entry.eventDate, entry.timing), sentOn: null, createdOn: iso(TODAY) });
});

const TASKS = [
  { id: 't1', label: 'Lab results ready to review', detail: 'Cleo: kidney panel', petId: 'p7' },
];

/* Stock products are counted as individual sale units. */
const STOCK_CATEGORIES = [
  { id: 'dry', label: 'Dry food' }, { id: 'wet', label: 'Wet food' },
  { id: 'medicine', label: 'Medicines' }, { id: 'grooming', label: 'Grooming' },
  { id: 'accessories', label: 'Accessories' },
];
const STOCK_ITEMS = [
  { id: 'st1', name: 'Hill’s Science Diet Adult Chicken · 2 kg', category: 'dry', cost: 24, price: 34, quantity: 18, reorderAt: 5 },
  { id: 'st2', name: 'Purina Pro Plan Sensitive Skin · 3 kg', category: 'dry', cost: 28.5, price: 39.95, quantity: 4, reorderAt: 5 },
  { id: 'st3', name: 'Royal Canin Renal Wet Food · 400 g', category: 'wet', cost: 2.4, price: 3.75, quantity: 26, reorderAt: 8 },
  { id: 'st4', name: 'Hill’s Prescription Diet i/d · 156 g', category: 'wet', cost: 2.8, price: 4.25, quantity: 3, reorderAt: 6 },
  { id: 'st5', name: 'Fipronil Flea & Tick Spot-on · 10–20 kg', category: 'medicine', cost: 7.25, price: 12.5, quantity: 12, reorderAt: 4 },
  { id: 'st6', name: 'Chlorhexidine Shampoo · 200 ml', category: 'grooming', cost: 6.5, price: 10, quantity: 7, reorderAt: 3 },
  { id: 'st7', name: 'Soft Recovery Collar · Medium', category: 'accessories', cost: 8, price: 14, quantity: 2, reorderAt: 3 },
  { id: 'st8', name: 'Nail Trimmer · Small Animal', category: 'accessories', cost: 5.5, price: 9.5, quantity: 9, reorderAt: 3 },
];
const STOCK_SALES = [];
/* 2. DATA HELPERS ========================================================= */
const petById = (id) => PETS.find((p) => p.id === id);
const clientById = (id) => CLIENTS.find((c) => c.id === id);
const staffById = (id) => STAFF.find((s) => s.id === id);
const petsOf = (clientId) => PETS.filter((p) => p.owner === clientId);
const invoiceTotal = (inv) => inv.items.reduce((sum, l) => sum + (Number(l.price) || 0) * (Number(l.qty) || 1), 0);
const stockItemById = (id) => STOCK_ITEMS.find((item) => item.id === id);
const stockCategoryLabel = (id) => STOCK_CATEGORIES.find((category) => category.id === id)?.label || 'Other';
const stockSalesRevenue = (dateIso) => STOCK_SALES.reduce((total, sale) => {
  const invoice = INVOICES.find((item) => item.id === sale.invoiceId);
  return invoice?.paidOn === dateIso ? total + sale.qty * sale.unitPrice : total;
}, 0);
const invoiceStatus = (inv) => (inv.paidOn ? 'paid' : inv.due < iso(TODAY) ? 'overdue' : 'due');
const byStart = (a, b) => toMin(a.start) - toMin(b.start);
const apptsOn = (dateIso) => APPTS.filter((a) => a.date === dateIso && a.status !== 'cancelled').sort(byStart);
const nextId = (prefix, list) => prefix + (Math.max(0, ...list.map((x) => Number(String(x.id).replace(/\D/g, '')))) + 1);

function petAge(pet) {
  const born = parseISO(pet.born);
  let months = (TODAY.getFullYear() - born.getFullYear()) * 12 + (TODAY.getMonth() - born.getMonth());
  if (TODAY.getDate() < born.getDate()) months--;
  const y = Math.floor(months / 12); const m = months % 12;
  if (y === 0) return plural(m, 'month');
  if (y < 3 && m) return `${plural(y, 'yr', 'yrs')} ${m} mo`;
  return plural(y, 'yr', 'yrs');
}

// The most recent dose of each vaccine for a pet. Older doses stay in the history but no longer count as "due".
const latestVaccines = (pet) => {
  const latest = new Map();
  pet.vaccines.forEach((v) => { const k = v.name.toLowerCase(); const cur = latest.get(k); if (!cur || v.given > cur.given) latest.set(k, v); });
  return [...latest.values()];
};

// Vaccine reminders: latest record per vaccine, due within 30 days or already overdue.
function vaccineReminders() {
  const out = [];
  PETS.forEach((p) => latestVaccines(p).forEach((v) => {
    const days = diffDays(parseISO(v.due), TODAY);
    if (days <= 30) out.push({ pet: p, vaccine: v, days });
  }));
  return out.sort((a, b) => a.days - b.days);
}

function dailySales(dateIso) {
  return INVOICES.filter((i) => i.paidOn === dateIso).reduce((s, i) => s + invoiceTotal(i), 0);
}
function dailyVisits(dateIso) {
  return APPTS.filter((a) => a.date === dateIso && a.status !== 'cancelled').length;
}

// Staff attendance for one day: off | scheduled | present | absent | leave
function attendance(staff, date) {
  if (!staff.days.includes(date.getDay())) return 'off';
  const off = diffDays(date, TODAY);
  if (staff.leave.includes(off)) return 'leave';
  if (off > 0) return 'scheduled';
  if (staff.absences.includes(off)) return 'absent';
  if (off < -40 && hashStr(staff.id + iso(date)) % 100 < 4) return 'absent';   // older months: a few sample absences
  if (off === 0 && new Date().getHours() * 60 + new Date().getMinutes() < toMin(staff.start)) return 'scheduled';
  return 'present';
}
const shiftHours = (s) => (toMin(s.end) - toMin(s.start)) / 60;
function monthTotals(staff, year, month) {
  const t = { scheduled: 0, present: 0, absent: 0, leave: 0, upcoming: 0, hours: 0 };
  const days = new Date(year, month + 1, 0).getDate();
  for (let d = 1; d <= days; d++) {
    const st = attendance(staff, new Date(year, month, d));
    if (st === 'off') continue;
    t.scheduled++;
    if (st === 'present') { t.present++; t.hours += shiftHours(staff); }
    else if (st === 'absent') t.absent++;
    else if (st === 'leave') t.leave++;
    else t.upcoming++;
  }
  return t;
}
const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function dayRange(days) {
  const order = [1, 2, 3, 4, 5, 6, 0].filter((d) => days.includes(d));
  const groups = []; let run = [];
  order.forEach((d, i) => {
    if (run.length && (d === 0 ? 7 : d) !== (run[run.length - 1] === 0 ? 7 : run[run.length - 1]) + 1) { groups.push(run); run = []; }
    run.push(d);
    if (i === order.length - 1) groups.push(run);
  });
  return groups.map((g) => (g.length > 2 ? `${weekdayNames[g[0]]}–${weekdayNames[g[g.length - 1]]}` : g.map((d) => weekdayNames[d]).join(', '))).join(', ');
}
const hoursText = (s) => `${fmtTime(s.start)} – ${fmtTime(s.end)}`;
function scheduleNotes(staff) {
  const notes = [];
  if (staff.leave.length) {
    const a = addDays(TODAY, Math.min(...staff.leave)); const b = addDays(TODAY, Math.max(...staff.leave));
    notes.push(`Time off ${fmtDate(a)}${staff.leave.length > 1 ? ' – ' + fmtDate(b) : ''}`);
  }
  notes.push(staff.note);
  return notes;
}

/* 3. UI BUILDING BLOCKS =================================================== */
const icon = (name, cls = '') => `<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const petEmoji = (p) => (p.species === 'Dog' ? '🐶' : '🐱');
const petTile = (p, size = 'md') => `<span class="pet-tile pet-tile--${size}" aria-hidden="true">${petEmoji(p)}</span>`;
const badge = (text, tone = '') => `<span class="badge ${tone ? 'badge--' + tone : ''}">${esc(text)}</span>`;
const APPT_STATUS = { 'checked-in': 'Checked in', 'in-progress': 'In progress', confirmed: 'Upcoming', unconfirmed: 'Unconfirmed', completed: 'Completed', cancelled: 'Cancelled' };
const apptBadge = (a) => badge(APPT_STATUS[a.status], a.status === 'completed' || a.status === 'cancelled' ? 'neutral' : a.status === 'checked-in' ? 'green' : a.status === 'in-progress' ? 'sky' : '');
const invoiceBadge = (inv) => { const s = invoiceStatus(inv); return s === 'paid' ? badge('Paid', 'green') : s === 'overdue' ? badge('Overdue', 'red') : badge('Due ' + fmtShort(inv.due)); };
const contactIcon = (method) => icon(CONTACT[method].icon);
const emptyState = (title, text, action = '') => `<div class="empty"><h3>${esc(title)}</h3><p>${esc(text)}</p>${action}</div>`;
const pageHead = (title, sub, actionHtml = '') => `
  <div class="page-head"><div class="page-head__text"><h1 id="page-title" tabindex="-1">${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</div>${actionHtml}</div>`;

function sparkline(values, up) {
  const w = 150, h = 40, p = 4;
  const max = Math.max(...values), min = Math.min(...values);
  const x = (i) => p + (i * (w - 2 * p)) / (values.length - 1);
  const y = (v) => (max === min ? h / 2 : h - p - ((v - min) / (max - min)) * (h - 2 * p));
  const pts = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const last = values.length - 1;
  return `<svg class="spark spark--${up ? 'up' : 'down'}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Sales over the last seven days, ${up ? 'rising' : 'falling'} today">
    <polygon class="spark__area" points="${x(0)},${h - p} ${pts} ${x(last)},${h - p}"/>
    <polyline class="spark__line" points="${pts}"/>
    <circle class="spark__dot" cx="${x(last).toFixed(1)}" cy="${y(values[last]).toFixed(1)}" r="3.5"/>
  </svg>`;
}

// Arrow chart: a line through the daily values that ends in an arrowhead pointing the way the last day moved.
// Points sit at the centre of seven equal columns so the day labels underneath line up with them.
function arrowChart(values, up, label) {
  const w = 210, h = 28, py = 5;
  const max = Math.max(...values), min = Math.min(...values);
  const x = (i) => (w * (i + 0.5)) / values.length;
  const y = (v) => (max === min ? h / 2 : h - py - ((v - min) / (max - min)) * (h - 2 * py));
  const n = values.length - 1;
  const tx = x(n), ty = y(values[n]);
  const ang = Math.atan2(ty - y(values[n - 1]), tx - x(n - 1));
  const bx = tx - Math.cos(ang) * 9, by = ty - Math.sin(ang) * 9;          // base centre of the arrowhead
  const nx = -Math.sin(ang) * 5, ny = Math.cos(ang) * 5;                   // half-width of the arrowhead
  const line = [...values.slice(0, n).map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`), `${bx.toFixed(1)},${by.toFixed(1)}`].join(' ');
  const dots = values.slice(0, n).map((v, i) => `<circle class="arrow__dot" cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="2.5"/>`).join('');
  return `<svg class="arrow arrow--${up ? 'up' : 'down'}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">
    <polyline class="arrow__line" points="${line}"/>${dots}
    <polygon class="arrow__head" points="${tx.toFixed(1)},${ty.toFixed(1)} ${(bx + nx).toFixed(1)},${(by + ny).toFixed(1)} ${(bx - nx).toFixed(1)},${(by - ny).toFixed(1)}"/>
  </svg>`;
}

/* 4. VIEWS ================================================================ */

/* ---- Dashboard ---- */
function viewDashboard() {
  const todayIso = iso(TODAY);
  const appts = apptsOn(todayIso);
  const checkedIn = appts.filter((a) => a.status === 'checked-in').length;
  const waiting = appts.filter((a) => a.status === 'confirmed' || a.status === 'unconfirmed').length;

  // Sales: seven-day series, color decided by today vs yesterday
  const series = [...Array(7)].map((_, i) => dailySales(iso(addDays(TODAY, i - 6))));
  const today = series[6], yest = series[5];
  const up = today >= yest;
  const pct = yest > 0 ? Math.round(((today - yest) / yest) * 100) : null;
  const deltaText = pct === null ? 'No sales yesterday' : `${pct >= 0 ? '+' : ''}${pct}% vs yesterday`;

  const unpaid = INVOICES.filter((i) => !i.paidOn);
  const dues = unpaid.reduce((s, i) => s + invoiceTotal(i), 0);
  const overdue = unpaid.filter((i) => invoiceStatus(i) === 'overdue');

  // Activity chart
  const days = [...Array(7)].map((_, i) => { const d = addDays(TODAY, i - 6); return { d, n: dailyVisits(iso(d)) }; });
  const total7 = days.reduce((s, x) => s + x.n, 0);
  const actUp = days[6].n >= days[5].n;                                   // today vs yesterday, like the sales card
  const actPct = days[5].n > 0 ? Math.round(((days[6].n - days[5].n) / days[5].n) * 100) : null;
  const actDelta = actPct === null ? 'No visits yesterday' : `${actPct >= 0 ? '+' : ''}${actPct}% vs yesterday`;
  const actLabel = `Visits per day over the last seven days, ${actUp ? 'rising' : 'falling'} today: ${days.map((x) => `${fmtDate(x.d, { weekday: 'long' })} ${x.n}`).join(', ')}`;

  return `
  ${pageHead('Dashboard', `${fmtDate(TODAY, { weekday: 'long', month: 'long', day: 'numeric' })} · ${CLINIC_NAME}`)}

  <section class="grid-4" aria-label="Today at a glance">
    <article class="card stat">
      <span class="stat__label">Today's visits</span>
      <span class="stat__value num">${appts.length}</span>
      <span class="stat__foot">${checkedIn} checked in · ${waiting} still to come</span>
    </article>
    <article class="card stat">
      <span class="stat__label">Today's sales</span>
      <span class="stat__value num">${money(today)}</span>
      <div class="trend trend--${up ? 'up' : 'down'}">
        ${sparkline(series, up)}
        <span class="trend__delta">${deltaText}</span>
      </div>
    </article>
    <article class="card stat">
      <span class="stat__label">Outstanding dues</span>
      <span class="stat__value num">${money(dues)}</span>
      <span class="stat__foot">${plural(unpaid.length, 'unpaid invoice')} · ${overdue.length} overdue</span>
    </article>
    <article class="card stat">
      <span class="stat__label">Clinic activity <span class="stat__sub">· last 7 days</span></span>
      <div class="stat__row"><span class="stat__value num">${total7}</span><span class="trend__delta ${actUp ? 'is-up' : 'is-down'}">${actDelta}</span></div>
      <div class="arrow-wrap">${arrowChart(days.map((x) => x.n), actUp, actLabel)}
        <div class="arrow-days" aria-hidden="true">${days.map((x, i) => `<span>${i === 6 ? 'Today' : fmtDate(x.d, { weekday: 'short' })}</span>`).join('')}</div></div>
    </article>
  </section>

  <section class="quick grid-3" aria-label="Quick actions">
    <button class="qa" type="button" data-action="book-appointment">
      <span class="qa__head">${icon('calendar')}Book an appointment</span>
      <span class="qa__sub">Add a visit to the schedule</span>
    </button>
    <button class="qa" type="button" data-action="register-patient">
      <span class="qa__head">${icon('paw')}Register a patient</span>
      <span class="qa__sub">Create a pet record for a client</span>
    </button>
    <button class="qa" type="button" data-action="create-invoice">
      <span class="qa__head">${icon('card')}Create an invoice</span>
      <span class="qa__sub">Bill a client for today's visit</span>
    </button>
  </section>

  <div class="dash-main">
    <div class="stack">
      <section class="card" aria-labelledby="h-today">
        <div class="card__head"><h2 id="h-today">Today's appointments</h2><a href="#/appointments" data-day="${todayIso}">Open calendar</a></div>
        ${appts.length ? `<ul class="list">${appts.map((a) => {
          const p = petById(a.petId); const o = clientById(p.owner);
          return `<li class="list__item"><button class="row" type="button" data-appt="${a.id}">
            <span class="row__time">${fmtTime(a.start)}<small>${a.dur} min</small></span>
            ${petTile(p)}
            <span class="row__main"><span class="row__title">${esc(p.name)} <span class="muted" style="font-weight:400">· ${esc(a.type)}</span></span>
              <span class="row__sub">${esc(o.name)} · ${esc(staffById(a.vetId).name)}</span></span>
            <span class="row__end">${apptBadge(a)}${a.notes.startsWith('Demo appointment') ? ` ${badge('Demo · try Start', 'sky')}` : ''}</span></button></li>`;
        }).join('')}</ul>` : emptyState('No visits booked today', 'Booked appointments appear here with their check-in status.', '<button class="btn btn--primary" type="button" data-action="book-appointment">Book an appointment</button>')}
      </section>

      <section class="card" aria-labelledby="h-attn">
        <div class="card__head"><h2 id="h-attn">Need your attention</h2></div>
        ${renderAttention()}
      </section>
    </div>

    <div class="stack">
      <section class="card" aria-labelledby="h-vax">
        <div class="card__head"><h2 id="h-vax">Vaccine reminders</h2><a href="#/patients">All patients</a></div>
        ${(() => {
          const r = vaccineReminders().slice(0, 6);
          return r.length ? `<ul class="list">${r.map(({ pet, vaccine, days }) => `
            <li class="list__item"><a class="row" href="#/patients/${pet.id}">
              ${petTile(pet)}
              <span class="row__main"><span class="row__title">${esc(vaccine.name)} · ${esc(pet.name)}</span><span class="row__sub">${esc(clientById(pet.owner).name)}</span></span>
              <span class="row__end">${badge(dueText(days))}</span></a></li>`).join('')}</ul>`
            : emptyState('No vaccines due', 'Reminders appear 30 days before a vaccine is due.');
        })()}
      </section>
    </div>
  </div>`;
}

function renderAttention() {
  const items = [];
  INVOICES.filter((i) => invoiceStatus(i) === 'overdue').sort((a, b) => a.due.localeCompare(b.due)).forEach((i) => {
    const late = diffDays(TODAY, parseISO(i.due));
    items.push({ tag: 'Overdue invoice', title: `${i.id} · ${clientById(i.clientId).name}`, sub: `${money(invoiceTotal(i))}, overdue by ${plural(late, 'day')}`, href: '#/billing' });
  });
  APPTS.filter((a) => a.status === 'unconfirmed' && diffDays(parseISO(a.date), TODAY) >= 0 && diffDays(parseISO(a.date), TODAY) <= 3)
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)).forEach((a) => {
      const p = petById(a.petId);
      items.push({ tag: 'Unconfirmed', title: `${p.name}: ${a.type}`, sub: `${relDay(a.date)}, ${fmtTime(a.start)} · ask ${clientById(p.owner).name} by ${CONTACT[clientById(p.owner).contact].verb}`, href: '#/appointments', day: a.date });
    });
  STAFF.forEach((s) => {
    if (attendance(s, TODAY) === 'absent') items.push({ tag: 'Attendance', title: `${s.name} is absent today`, sub: `Scheduled ${hoursText(s)}. Arrange cover or record the reason.`, href: `#/staff/${s.id}` });
  });
  STAFF.forEach((s) => {
    const t = monthTotals(s, TODAY.getFullYear(), TODAY.getMonth());
    if (t.absent >= 2 && attendance(s, TODAY) !== 'absent') items.push({ tag: 'Attendance', title: `${s.name}: ${t.absent} absences this month`, sub: 'Review before payroll.', href: `#/staff/${s.id}` });
  });
  TASKS.forEach((t) => items.push({ tag: 'Lab results', title: t.label, sub: t.detail, href: `#/patients/${t.petId}` }));
  if (!items.length) return emptyState('Nothing needs follow-up', 'Overdue invoices, unconfirmed visits and attendance issues will show here.');
  return `<ul class="list">${items.map((it) => `
    <li class="list__item"><a class="row" href="${it.href}" ${it.day ? `data-day="${it.day}"` : ''}>
      <span class="row__end" style="width:136px;justify-content:flex-start">${badge(it.tag)}</span>
      <span class="row__main"><span class="row__title">${esc(it.title)}</span><span class="row__sub">${esc(it.sub)}</span></span>
      <span class="row__end">${icon('chev-r', 'icon--sm')}</span></a></li>`).join('')}</ul>`;
}

/* ---- Clients ---- */
const ui = { clientFormOpen: false, clientQuery: '', patientQuery: '', patientSpecies: 'all', editingClient: false, cal: { view: 'week', anchor: new Date(TODAY) }, staffMonth: null, stockCategory: 'all', stockQuery: '', stockLowOnly: false };

function clientCardsHtml(query) {
  const q = query.trim().toLowerCase();
  const list = CLIENTS.filter((c) => !q || [c.name, c.phone, c.email, ...petsOf(c.id).map((p) => p.name)].join(' ').toLowerCase().includes(q))
    .sort((a, b) => a.name.localeCompare(b.name));
  if (!list.length) return emptyState('No clients match your search', `Nothing found for "${query}". Check the spelling or search by phone number or pet name.`);
  return `<div class="client-grid">${list.map((c) => `
    <a class="card card--link client-card" href="#/clients/${c.id}" aria-label="Open ${esc(c.name)}'s profile">
      <div class="client-card__top"><span class="avatar" aria-hidden="true">${initials(c.name)}</span>
        <div><h3>${esc(c.name)}</h3>${badge('Prefers ' + CONTACT[c.contact].label)}</div></div>
      <div class="client-card__contacts">
        <span class="contact-line">${icon('phone')}<span>${esc(c.phone)}</span></span>
        <span class="contact-line">${icon('mail')}<span>${esc(c.email)}</span></span>
      </div>
      <div class="client-card__pets">${petsOf(c.id).length ? petsOf(c.id).map((p) => `<span class="pet-pill">${petTile(p, 'sm')}${esc(p.name)}</span>`).join('') : '<span class="muted small">No pets registered yet</span>'}</div>
    </a>`).join('')}</div>`;
}

function clientFormHtml(client) {
  const c = client || { name: '', phone: '', email: '', contact: 'phone' };
  return `
  <form data-form="${client ? 'edit-client' : 'add-client'}" novalidate ${client ? `data-id="${client.id}"` : ''}>
    <div class="form-grid">
      <div class="field"><label for="f-name">Full name</label><input class="input" id="f-name" name="name" autocomplete="off" value="${esc(c.name)}" required></div>
      <div class="field"><label for="f-phone">Phone number</label><input class="input" id="f-phone" name="phone" type="tel" value="${esc(c.phone)}" placeholder="+1 (555) 010-0100" required></div>
      <div class="field"><label for="f-email">Email address</label><input class="input" id="f-email" name="email" type="email" value="${esc(c.email)}" placeholder="name@example.com" required></div>
      <div class="field"><span class="label" id="lbl-contact">Preferred contact method</span>
        <div class="radio-row" role="radiogroup" aria-labelledby="lbl-contact">
          ${Object.entries(CONTACT).map(([k, v]) => `<label class="radio-pill"><input type="radio" name="contact" value="${k}" ${c.contact === k ? 'checked' : ''}><span>${icon(v.icon, 'icon--sm')}${v.label}</span></label>`).join('')}
        </div></div>
    </div>
    <div class="form-actions">
      <button class="btn btn--primary btn--lg" type="submit">${client ? 'Save changes' : 'Add client'}</button>
      <button class="btn btn--danger btn--lg" type="button" data-action="${client ? 'cancel-edit-client' : 'toggle-client-form'}">Cancel</button>
    </div>
  </form>`;
}

function viewClients() {
  return `
  ${pageHead('Client Management', `${plural(CLIENTS.length, 'client')} and ${plural(PETS.length, 'registered pet')}`,
    '<button class="btn btn--primary btn--lg" type="button" data-action="toggle-client-form" aria-expanded="' + ui.clientFormOpen + '" aria-controls="client-form-panel">Add a client</button>')}
  <section class="card add-panel" id="client-form-panel" ${ui.clientFormOpen ? '' : 'hidden'} aria-label="Add a client">
    <div class="card__body"><h2 style="margin-bottom:16px">New client</h2>${clientFormHtml()}</div>
  </section>
  <div class="toolbar"><div class="search">${icon('search')}<input class="input" id="client-search" type="search" placeholder="Search by name, phone or pet" value="${esc(ui.clientQuery)}" aria-label="Search clients"></div></div>
  <div id="client-results" aria-live="polite">${clientCardsHtml(ui.clientQuery)}</div>`;
}

function viewClient(id) {
  const c = clientById(id);
  if (!c) return viewNotFound('That client could not be found.');
  const pets = petsOf(c.id);
  const invs = INVOICES.filter((i) => i.clientId === c.id).sort((a, b) => b.date.localeCompare(a.date));
  const owed = invs.filter((i) => !i.paidOn).reduce((s, i) => s + invoiceTotal(i), 0);
  const upcoming = APPTS.filter((a) => pets.some((p) => p.id === a.petId) && a.date >= iso(TODAY) && a.status !== 'cancelled').sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  return `
  <a class="crumb" href="#/clients">${icon('back', 'icon--sm')}All clients</a>
  <section class="card record__hero" style="margin-bottom:16px">
    <span class="avatar avatar--lg" aria-hidden="true">${initials(c.name)}</span>
    <div style="flex:1;min-width:220px"><h1 id="page-title" tabindex="-1">${esc(c.name)}</h1>
      <p class="muted">Client for ${Math.max(1, Math.round(c.since / 365))} ${Math.round(c.since / 365) <= 1 ? 'year' : 'years'} · ${plural(pets.length, 'pet')}</p></div>
    <button class="btn btn--secondary btn--lg" type="button" data-action="edit-client">${icon('edit', 'icon--sm')}Edit contact details</button>
  </section>

  ${ui.editingClient ? `<section class="card add-panel" aria-label="Edit contact details"><div class="card__body"><h2 style="margin-bottom:16px">Edit contact details</h2>${clientFormHtml(c)}</div></section>` : ''}

  <div class="record">
    <div class="stack">
      <section class="card"><div class="card__head"><h2>Pets</h2><button class="btn btn--secondary btn--sm" type="button" data-action="register-patient" data-owner="${c.id}">Register a patient</button></div>
        ${pets.length ? `<ul class="list">${pets.map((p) => `<li class="list__item"><a class="row" href="#/patients/${p.id}">${petTile(p)}
          <span class="row__main"><span class="row__title">${esc(p.name)}</span><span class="row__sub">${esc(p.breed)} · ${petAge(p)} · ${p.weight} kg</span></span>
          <span class="row__end">${icon('chev-r', 'icon--sm')}</span></a></li>`).join('')}</ul>` : emptyState('No pets registered', `Register ${c.name.split(' ')[0]}'s first pet to start a patient record.`)}
      </section>
      <section class="card"><div class="card__head"><h2>Invoices</h2><button class="btn btn--primary btn--sm" type="button" data-action="create-invoice" data-client="${c.id}">Create invoice</button></div>
        ${invs.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Invoice</th><th>Date</th><th class="right">Amount</th><th>Status</th></tr></thead><tbody>
          ${invs.map((i) => `<tr class="is-clickable" tabindex="0" data-invoice="${i.id}" aria-label="Open ${i.id}"><td><strong>${i.id}</strong></td><td>${fmtShort(i.date)}</td><td class="right num">${money(invoiceTotal(i))}</td><td>${invoiceBadge(i)}</td></tr>`).join('')}</tbody></table></div>`
          : emptyState('No invoices yet', 'Invoices you create for this client appear here.')}
      </section>
    </div>
    <div class="stack">
      <section class="card"><div class="card__head"><h2>Contact</h2></div><div class="card__body" style="display:flex;flex-direction:column;gap:12px">
        <span class="contact-line">${icon('phone')}<span>${esc(c.phone)}</span></span>
        <span class="contact-line">${icon('mail')}<span>${esc(c.email)}</span></span>
        <span class="contact-line">${contactIcon(c.contact)}<span>Prefers ${CONTACT[c.contact].label}</span></span></div></section>
      <section class="card"><div class="card__head"><h2>Balance</h2></div><div class="card__body">
        <p class="stat__value num" style="font-size:1.75rem">${money(owed)}</p><p class="muted">${owed ? 'Outstanding across unpaid invoices' : 'Nothing outstanding'}</p></div></section>
      <section class="card"><div class="card__head"><h2>Upcoming visits</h2></div>
        ${upcoming.length ? `<ul class="list">${upcoming.slice(0, 5).map((a) => `<li class="list__item"><button class="row" type="button" data-appt="${a.id}"><span class="row__main"><span class="row__title">${esc(petById(a.petId).name)}: ${esc(a.type)}</span><span class="row__sub">${relDay(a.date)}, ${fmtTime(a.start)}</span></span>${apptBadge(a)}</button></li>`).join('')}</ul>`
          : emptyState('No upcoming visits', 'Book one from the Appointments page.')}
      </section>
    </div>
  </div>`;
}

/* ---- Patients ---- */
function patientRowsHtml() {
  const q = ui.patientQuery.trim().toLowerCase();
  const list = PETS.filter((p) => (ui.patientSpecies === 'all' || p.species === ui.patientSpecies)
    && (!q || [p.name, p.breed, clientById(p.owner).name].join(' ').toLowerCase().includes(q))).sort((a, b) => a.name.localeCompare(b.name));
  if (!list.length) return `<tr><td colspan="7">${emptyState('No patients match', 'Try a different name, breed or owner, or clear the species filter.')}</td></tr>`;
  return list.map((p) => {
    const next = latestVaccines(p).sort((a, b) => a.due.localeCompare(b.due))[0];
    const days = next ? diffDays(parseISO(next.due), TODAY) : null;
    const flags = p.allergies.length + p.chronic.length;
    return `<tr class="is-clickable" tabindex="0" data-href="#/patients/${p.id}" aria-label="Open ${esc(p.name)}'s record">
      <td><div class="who">${petTile(p)}<div><strong><a href="#/patients/${p.id}">${esc(p.name)}</a></strong><span class="sub">${p.species} · ${esc(p.breed)}</span></div></div></td>
      <td>${petAge(p)}</td><td class="num">${p.weight} kg</td>
      <td>${esc(clientById(p.owner).name)}</td>
      <td>${flags ? badge(plural(flags, 'alert')) : '<span class="muted">None</span>'}</td>
      <td>${next ? badge(days < 0 ? `Overdue · ${next.name}` : `${next.name} · ${fmtShort(next.due)}`, days < 0 ? 'red' : '') : '<span class="muted">None</span>'}</td>
      <td class="right">${icon('chev-r', 'icon--sm')}</td></tr>`;
  }).join('');
}

function viewPatients() {
  return `
  ${pageHead('Patient Directory', `${plural(PETS.length, 'patient')} across ${plural(CLIENTS.length, 'client')}`, '<button class="btn btn--primary btn--lg" type="button" data-action="register-patient">Register a patient</button>')}
  <div class="toolbar">
    <div class="search">${icon('search')}<input class="input" id="patient-search" type="search" placeholder="Search by pet, breed or owner" value="${esc(ui.patientQuery)}" aria-label="Search patients"></div>
    <select class="input" id="patient-species" aria-label="Filter by species">
      <option value="all">All species</option><option value="Dog" ${ui.patientSpecies === 'Dog' ? 'selected' : ''}>Dogs</option><option value="Cat" ${ui.patientSpecies === 'Cat' ? 'selected' : ''}>Cats</option>
    </select>
  </div>
  <section class="card"><div class="table-wrap"><table class="table">
    <thead><tr><th>Patient</th><th>Age</th><th>Weight</th><th>Owner</th><th>Alerts</th><th>Next vaccine</th><th><span class="sr-only">Open record</span></th></tr></thead>
    <tbody id="patient-rows">${patientRowsHtml()}</tbody></table></div></section>`;
}

function medStatus(m, visitDate) {
  if (m.refill) {
    const d = diffDays(parseISO(m.refill), TODAY);
    if (d >= 0) return { active: true, badge: badge('Next · ' + fmtShort(m.refill)) };
  }
  if (m.days > 0) {
    const end = addDays(parseISO(visitDate), m.days);
    if (diffDays(end, TODAY) >= 0) return { active: true, badge: badge('Until ' + fmtDate(end)) };
  }
  return { active: false, badge: badge('Completed', 'neutral') };
}

function viewPatient(id) {
  const p = petById(id);
  if (!p) return viewNotFound('That patient could not be found.');
  const o = clientById(p.owner);
  const visits = [...p.visits].sort((a, b) => b.date.localeCompare(a.date));
  const meds = visits.flatMap((v) => v.meds.map((m) => ({ ...m, date: v.date, vetId: v.vetId, status: medStatus(m, v.date) })));
  const anyActive = meds.some((m) => m.status.active);
  const activeVisit = APPTS.find((a) => a.petId === p.id && a.date === iso(TODAY) && a.status === 'in-progress');
  const vax = [...p.vaccines].sort((a, b) => b.given.localeCompare(a.given));
  const latestVax = new Set(latestVaccines(p));
  const diags = [...(p.diagnostics || [])].sort((a, b) => b.date.localeCompare(a.date));
  const tiles = [];
  tiles.push(p.allergies.length ? `<div class="alert-tile alert-tile--allergy"><span class="alert-tile__label">Allergy</span><ul>${p.allergies.map((a) => `<li>${esc(a)}</li>`).join('')}</ul></div>`
    : '<div class="alert-tile alert-tile--none">No known allergies</div>');
  tiles.push(p.chronic.length ? `<div class="alert-tile"><span class="alert-tile__label">Chronic condition</span><ul>${p.chronic.map((a) => `<li>${esc(a)}</li>`).join('')}</ul></div>`
    : '<div class="alert-tile alert-tile--none">No chronic conditions</div>');

  return `
  <a class="crumb" href="#/patients">${icon('back', 'icon--sm')}Patient Directory</a>
  <section class="card record__hero">
    ${petTile(p, 'lg')}
    <div style="flex:1;min-width:220px"><h1 id="page-title" tabindex="-1">${esc(p.name)}</h1>
      <p class="muted">${p.species} · ${esc(p.breed)} · ${petAge(p)} · ${p.weight} kg</p></div>
    <div class="record__actions"><button class="btn btn--secondary btn--lg" type="button" data-action="add-reminder" data-client="${o.id}" data-pet="${p.id}">Add reminder</button><button class="btn btn--primary btn--lg" type="button" data-action="book-appointment" data-pet="${p.id}">Book an appointment</button></div>
  </section>

  ${activeVisit ? `<section class="card visit-active" aria-label="Visit in progress"><div><span class="visit-active__eyebrow">Visit in progress</span><strong>${esc(activeVisit.type)} · ${fmtTime(activeVisit.start)} · ${esc(staffById(activeVisit.vetId).name)}</strong><p class="muted small">Add consultation notes, vaccines or other care to this patient record.</p></div><button class="btn btn--primary" type="button" data-action="end-visit" data-id="${activeVisit.id}">End visit</button></section>` : ''}
  <div class="record">
    <div class="stack">
      <section class="card" aria-labelledby="h-consult"><div class="card__head"><h2 id="h-consult">Consultation history</h2><div class="card__tools"><span class="muted small">${plural(visits.length, 'visit')}</span><button class="btn btn--primary btn--sm" type="button" data-action="add-consult" data-pet="${p.id}">Add a consult</button></div></div>
        ${visits.length ? `<ol class="timeline">${visits.map((v) => `<li class="visit">
          <div class="visit__date">${fmtDate(parseISO(v.date), { month: 'short', day: 'numeric' })}<small>${parseISO(v.date).getFullYear()}</small></div>
          <div><p class="visit__title">${esc(v.reason)}</p>
            <dl><dt>Outcome</dt><dd>${esc(v.outcome)}</dd><dt>Clinician</dt><dd>${esc(staffById(v.vetId).name)}</dd>
            <dt>Medication</dt><dd>${v.meds.length ? v.meds.map((m) => esc(m.name)).join(', ') : 'None given'}</dd></dl></div></li>`).join('')}</ol>`
          : emptyState('No visits recorded', 'Visit notes appear here after a consultation.')}
      </section>

      <section class="card" aria-labelledby="h-meds"><div class="card__head"><h2 id="h-meds">Medication history</h2>${anyActive ? badge(plural(meds.filter((m) => m.status.active).length, 'active medication')) : badge('No active medication', 'neutral')}</div>
        ${meds.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Medication</th><th>Dose</th><th>Given</th><th>Status</th></tr></thead><tbody>
          ${meds.map((m) => `<tr><td><strong>${esc(m.name)}</strong><span class="sub muted small" style="display:block">${esc(staffById(m.vetId).name)}</span></td><td>${esc(m.dose)}</td><td style="white-space:nowrap">${fmtFull(m.date)}</td><td>${m.status.badge}</td></tr>`).join('')}</tbody></table></div>`
          : emptyState('No medication recorded', 'Medicines given or prescribed will be listed here.')}
      </section>

      <section class="card" aria-labelledby="h-vax"><div class="card__head"><h2 id="h-vax">Vaccination history</h2><button class="btn btn--primary btn--sm" type="button" data-action="add-vaccine" data-pet="${p.id}">Add a vaccine</button></div>
        ${vax.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Vaccine</th><th>Given</th><th>Next due</th></tr></thead><tbody>
          ${vax.map((v) => { const d = diffDays(parseISO(v.due), TODAY); return `<tr><td><strong>${esc(v.name)}</strong></td><td>${fmtFull(v.given)}</td><td>${!latestVax.has(v) ? badge('Renewed', 'neutral') : d < 0 ? badge('Overdue · ' + fmtShort(v.due), 'red') : badge('Next · ' + fmtShort(v.due))}</td></tr>`; }).join('')}</tbody></table></div>`
          : emptyState('No vaccines recorded', 'Vaccines and their due dates will be listed here.')}
      </section>
    </div>

    <div class="stack">
      <section class="card"><div class="card__head"><h2>Details</h2></div><div class="card__body">
        <dl class="facts">
          <div><dt>Species</dt><dd>${p.species}</dd></div><div><dt>Breed</dt><dd>${esc(p.breed)}</dd></div>
          <div><dt>Sex</dt><dd>${esc(p.sex)}</dd></div><div><dt>Age</dt><dd>${petAge(p)}</dd></div>
          <div><dt>Weight</dt><dd>${p.weight} kg</dd></div><div><dt>Blood type</dt><dd>${p.blood ? esc(p.blood) : 'Not recorded'}</dd></div>
        </dl></div></section>
      <section class="card"><div class="card__head"><h2>Owner</h2></div>
        <a class="row" href="#/clients/${o.id}"><span class="avatar" aria-hidden="true">${initials(o.name)}</span>
          <span class="row__main"><span class="row__title">${esc(o.name)}</span><span class="row__sub">${esc(o.phone)}</span><span class="row__sub">${esc(o.email)}</span></span>
          <span class="row__end">${icon('chev-r', 'icon--sm')}</span></a>
        <div class="card__body" style="padding-top:0"><span class="contact-line">${contactIcon(o.contact)}<span>Prefers ${CONTACT[o.contact].label}</span></span></div>
      </section>
      <section class="card"><div class="card__head"><h2>Allergies and conditions</h2></div><div class="card__body"><div class="alert-stack">${tiles.join('')}</div></div></section>
      <section class="card" aria-labelledby="h-diag"><div class="card__head"><h2 id="h-diag">Diagnostic techniques</h2><span class="muted small">${diags.length}</span></div>
        <div class="diag-add"><button class="btn btn--primary btn--sm btn--block" type="button" data-action="add-diagnostic" data-pet="${p.id}">Add Diagnostic Technique</button></div>
        ${diags.length ? `<ul class="diag-list">${diags.map((d) => `<li class="diag" data-diag="${d.id}" tabindex="0" aria-label="Preview ${esc(d.name)}">
          <div class="diag__top">${badge(`${d.category === 'lab' ? 'Lab' : 'Imaging'} · ${d.type}`)}<span class="muted small">${fmtFull(d.date)}</span></div>
          <p class="diag__name">${esc(d.name)}</p>
          <dl><dt>Findings</dt><dd>${esc(d.findings)}</dd><dt>Diagnosis</dt><dd>${esc(d.diagnosis)}</dd></dl>
          ${d.file ? `<a class="diag__file" href="${esc(d.file.url)}" target="_blank" rel="noopener">View report (PDF) · ${esc(d.file.name)} · ${fileSize(d.file.size)}</a>` : ''}</li>`).join('')}</ul>`
          : emptyState('No tests recorded', 'Lab tests and imaging done for this patient will be listed here.')}
      </section>
    </div>
  </div>`;
}

/* ---- Billing ---- */
function invoiceStockOptions(selected = '') {
  return '<option value="">Custom item · type below</option>' + STOCK_ITEMS.filter((item) => item.quantity > 0)
    .map((item) => `<option value="${item.id}" ${item.id === selected ? 'selected' : ''}>${esc(item.name)} · ${item.quantity} available</option>`).join('');
}

function lineRowHtml(l = {}) {
  const stockItem = l.stockId ? stockItemById(l.stockId) : null;
  return `<div class="line" data-line data-stock-id="${stockItem ? stockItem.id : ''}">
    <div class="line__item">
      <select class="input" name="stock" aria-label="Choose a stock product or enter a custom item">${invoiceStockOptions(l.stockId || '')}</select>
      <input class="input" name="desc" aria-label="Item description" placeholder="e.g. Wellness exam" value="${esc(l.desc || '')}" autocomplete="off" ${stockItem ? 'readonly' : ''}>
    </div>
    <input class="input num" name="qty" aria-label="Amount or quantity (optional)" type="number" min="0" step="any" inputmode="decimal" placeholder="Optional" value="${l.qty && l.qty !== 1 ? esc(l.qty) : ''}">
    <input class="input num" name="price" aria-label="Price" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0.00" value="${esc(l.price ?? '')}">
    <button class="icon-btn" type="button" data-action="remove-line" aria-label="Remove line item" title="Remove line item">${icon('trash')}</button>
  </div>`;
}

function syncInvoiceStockRow(row) {
  const select = $('[name=stock]', row), desc = $('[name=desc]', row), price = $('[name=price]', row), qty = $('[name=qty]', row);
  const item = stockItemById(select.value);
  if (item) {
    desc.value = item.name; desc.readOnly = true; price.value = item.price;
    qty.step = '1'; qty.min = '1'; qty.placeholder = '1'; qty.value = qty.value && Number.isInteger(Number(qty.value)) ? String(Math.min(Number(qty.value), item.quantity)) : '1'; qty.max = item.quantity;
    row.dataset.stockId = item.id;
  } else {
    const previousStock = row.dataset.stockId;
    desc.readOnly = false; qty.step = 'any'; qty.min = '0'; qty.placeholder = 'Optional'; qty.removeAttribute('max');
    if (previousStock) { desc.value = ''; price.value = ''; qty.value = ''; }
    delete row.dataset.stockId;
  }
  recalcInvoice();
}

function viewBilling() {
  const total = INVOICES.reduce((s, i) => s + invoiceTotal(i), 0);
  const unpaid = INVOICES.filter((i) => !i.paidOn);
  const overdue = unpaid.filter((i) => invoiceStatus(i) === 'overdue');
  const list = [...INVOICES].sort((a, b) => b.id.localeCompare(a.id));
  return `
  ${pageHead('Invoices & Billing', 'Create invoices, send them to clients and record payments', '<button class="btn btn--primary btn--lg" type="button" data-action="create-invoice">Create an invoice</button>')}
  <section class="card" aria-labelledby="h-list">
    <div class="card__head"><h2 id="h-list">Invoices</h2></div>
    <div class="summary">
      <div><strong class="num">${money0(unpaid.reduce((s, i) => s + invoiceTotal(i), 0))}</strong><span>Outstanding</span></div>
      <div><strong class="num">${money0(overdue.reduce((s, i) => s + invoiceTotal(i), 0))}</strong><span>${plural(overdue.length, 'overdue invoice')}</span></div>
      <div><strong class="num">${money0(total - unpaid.reduce((s, i) => s + invoiceTotal(i), 0))}</strong><span>Collected</span></div>
    </div>
    <div class="table-wrap"><table class="table"><thead><tr><th>Invoice</th><th>Client</th><th class="right">Amount</th><th class="center col-status">Status</th><th><span class="sr-only">Actions</span></th></tr></thead>
      <tbody id="invoice-rows">${list.map((i) => invoiceRowHtml(i)).join('')}</tbody></table></div>
  </section>`;
}
function invoiceRowHtml(i) {
  const c = clientById(i.clientId);
  return `<tr class="is-clickable" tabindex="0" data-invoice="${i.id}" aria-label="Open ${i.id}"><td style="white-space:nowrap"><strong>${i.id}</strong><span class="muted small" style="display:block">${fmtShort(i.date)}</span></td>
    <td><a href="#/clients/${c.id}">${esc(c.name)}</a>${i.sent ? `<span class="muted small" style="display:block">Sent by ${CONTACT[i.sent].label}</span>` : ''}</td>
    <td class="right num">${money(invoiceTotal(i))}</td><td class="center col-status">${invoiceBadge(i)}</td>
    <td class="right">${i.paidOn ? '' : `<button class="btn btn--secondary btn--sm" type="button" data-action="record-payment" data-id="${i.id}">Mark paid</button>`}</td></tr>`;
}
const nextInvoiceId = () => 'INV-' + (Math.max(...INVOICES.map((i) => Number(i.id.replace(/\D/g, '')))) + 1);

/* ---- Appointments / calendar ---- */
function viewAppointments() {
  return `
  ${pageHead('Appointments', 'Day, week and month schedule for the whole clinic', '<button class="btn btn--primary btn--lg" type="button" data-action="book-appointment">Book an appointment</button>')}
  <div class="cal-bar">
    <div class="cal-nav">
      <button class="icon-btn" type="button" data-cal="prev" aria-label="Previous">${icon('chev-l')}</button>
      <button class="icon-btn" type="button" data-cal="next" aria-label="Next">${icon('chev-r')}</button>
    </div>
    <button class="btn btn--secondary" type="button" data-cal="today" style="height:44px">Today</button>
    <h2 class="cal-bar__title" id="cal-title" aria-live="polite"></h2>
    <div class="seg" role="group" aria-label="Calendar view">
      <button type="button" data-view="day">Day</button><button type="button" data-view="week">Week</button><button type="button" data-view="month">Month</button>
    </div>
  </div>
  <section class="card cal" id="cal" aria-label="Appointment calendar"></section>
  <section class="card confirm" aria-labelledby="h-confirm">
    <div class="card__head"><h2 id="h-confirm">Waiting for client confirmation</h2></div>
    <div id="confirm-list"></div>
  </section>
  <section class="card confirm" aria-labelledby="h-calendar-reminders">
    <div class="card__head"><div><h2 id="h-calendar-reminders">Client reminders</h2><p class="muted small">Upcoming and due reminders linked to patient records.</p></div><a href="#/appointments/reminders">Manage reminders →</a></div>
    <div id="calendar-reminder-list"></div>
  </section>`;
}

function viewActiveAppointments() {
  const today = iso(TODAY);
  const appointments = APPTS.filter((a) => a.date === today && a.status === 'in-progress')
    .sort((a, b) => a.start.localeCompare(b.start));
  return `
  ${pageHead('Active Appointments', `${fmtDate(TODAY, { weekday: 'long', month: 'long', day: 'numeric' })} · visits currently in progress`, '<a class="btn btn--primary btn--lg" href="#/appointments">Open calendar</a>')}
  ${appointments.length ? `<section class="active-visits" aria-label="Visits currently in progress">${appointments.map((a) => {
    const p = petById(a.petId); const owner = clientById(p.owner);
    return `<article class="card active-visit active-visit--current" data-active-appointment="${a.id}" tabindex="0" role="group" aria-label="${esc(p.name)} appointment. Activate the card background to open the patient record.">
      <div class="active-visit__time">${fmtTime(a.start)}</div>
      ${petTile(p, 'md')}
      <div class="active-visit__details"><div class="active-visit__title"><h2>${esc(p.name)}</h2>${apptBadge(a)}</div><p>${esc(a.type)} · ${esc(p.species)}${p.breed ? `, ${esc(p.breed)}` : ''}</p><p class="muted small">${esc(owner.name)} · ${esc(staffById(a.vetId).name)}</p>${a.notes ? `<p class="active-visit__note">${esc(a.notes)}</p>` : ''}</div>
      <div class="active-visit__actions"><button class="btn btn--primary" type="button" data-action="open-active-patient" data-id="${a.id}">Open patient record</button><button class="btn btn--secondary" type="button" data-action="end-visit" data-id="${a.id}">End visit</button></div>
    </article>`;
  }).join('')}</section>` : emptyState('No visits in progress', 'Start an appointment from the calendar or today’s appointments, and it will appear here.', '<a class="btn btn--primary" href="#/appointments">Open today’s calendar</a>')}`;
}

function layoutDay(list) {
  const items = list.map((a) => ({ a, s: toMin(a.start), e: Math.min(1440, toMin(a.start) + a.dur) })).sort((x, y) => x.s - y.s || y.e - x.e);
  const out = []; let group = []; let groupEnd = -1;
  const flush = () => {
    if (!group.length) return;
    const lanes = [];
    group.forEach((it) => { let l = lanes.findIndex((end) => end <= it.s); if (l === -1) { l = lanes.length; lanes.push(0); } lanes[l] = it.e; it.lane = l; });
    group.forEach((it) => { it.lanes = lanes.length; out.push(it); });
    group = [];
  };
  items.forEach((it) => { if (group.length && it.s >= groupEnd) { flush(); groupEnd = -1; } group.push(it); groupEnd = Math.max(groupEnd, it.e); });
  flush();
  return out;
}

function apptBlock(it) {
  const a = it.a; const p = petById(a.petId);
  const top = (it.s / 60) * HOUR_PX; const height = Math.max(40, ((it.e - it.s) / 60) * HOUR_PX - 2);
  const w = 100 / it.lanes;
  return `<button class="appt appt--${a.status} ${height < 62 ? 'appt--compact' : ''}" type="button" data-appt="${a.id}" style="top:${top}px;height:${height}px;left:calc(${it.lane * w}% + 2px);width:calc(${w}% - 4px)"
    aria-label="${esc(p.name)}, ${esc(a.type)}, ${fmtTime(a.start)}, ${APPT_STATUS[a.status]}">
    <span class="appt__time">${fmtTime(a.start)}</span><span class="appt__pet">${esc(p.name)}</span>${height >= 62 ? `<span class="appt__type">${esc(a.type)}</span>` : ''}</button>`;
}

function renderCalendar(scroll = true) {
  const host = $('#cal'); if (!host) return;
  const { view, anchor } = ui.cal;
  $$('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
  const title = $('#cal-title');

  if (view === 'month') {
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    const start = weekStart(first);
    const rows = Math.ceil((((first.getDay() + 6) % 7) + new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate()) / 7);
    title.textContent = fmtDate(first, { month: 'long', year: 'numeric' });
    const cells = [...Array(rows * 7)].map((_, i) => {
      const d = addDays(start, i); const list = apptsOn(iso(d));
      const out = d.getMonth() !== anchor.getMonth();
      return `<button type="button" class="month__cell ${out ? 'is-out' : ''} ${iso(d) === iso(TODAY) ? 'is-today' : ''}" data-day="${iso(d)}" aria-label="${fmtDate(d, { weekday: 'long', month: 'long', day: 'numeric' })}, ${plural(list.length, 'appointment')}">
        <span class="month__num">${d.getDate()}</span>
        ${list.slice(0, 3).map((a) => `<span class="chip chip--${a.status}">${fmtTime(a.start).replace(':00', '')} ${esc(petById(a.petId).name)}</span>`).join('')}
        ${list.length > 3 ? `<span class="month__more">+${list.length - 3} more</span>` : ''}${list.length && window.innerWidth <= 720 ? `<span class="month__more">${list.length}</span>` : ''}</button>`;
    }).join('');
    host.innerHTML = `<div class="month">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<div class="month__dow">${d}</div>`).join('')}${cells}</div>`;
    return;
  }

  const days = view === 'day' ? [startOfDay(anchor)] : [...Array(7)].map((_, i) => addDays(weekStart(anchor), i));
  title.textContent = view === 'day' ? fmtDate(days[0], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
    : `${fmtDate(days[0])} – ${fmtDate(days[6], { month: 'short', day: 'numeric', year: 'numeric' })}`;
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  host.innerHTML = `<div class="cal__scroll" id="cal-scroll" style="--cols:${days.length};--hour:${HOUR_PX}px">
    <div class="cal__head"><div></div>${days.map((d) => `<div class="cal__day ${view === 'day' ? 'cal__day--single' : ''} ${iso(d) === iso(TODAY) ? 'is-today' : ''}">
      ${view === 'day' ? `<strong>${fmtDate(d, { weekday: 'long', month: 'short', day: 'numeric' })}</strong>` : `${fmtDate(d, { weekday: 'short' })}<strong>${d.getDate()}</strong>`}</div>`).join('')}</div>
    <div class="cal__body">
      <div class="cal__times">${[...Array(24)].map((_, h) => `<span class="cal__time" style="top:${h === 0 ? 10 : h * HOUR_PX}px">${hourLabel(h)}</span>`).join('')}</div>
      ${days.map((d) => `<div class="cal__col ${iso(d) === iso(TODAY) ? 'is-today' : ''}">${layoutDay(apptsOn(iso(d))).map(apptBlock).join('')}
        ${iso(d) === iso(TODAY) ? `<span class="cal__now" style="top:${(nowMin / 60) * HOUR_PX}px"></span>` : ''}</div>`).join('')}
    </div></div>`;

  if (scroll) {
    // Jump to the earliest appointment shown; fall back to 8 AM when the range is empty.
    const mins = days.flatMap((d) => apptsOn(iso(d)).map((a) => toMin(a.start)));
    const target = mins.length ? Math.min(...mins) : 8 * 60;
    const sc = $('#cal-scroll');
    sc.scrollTop = Math.max(0, (target / 60) * HOUR_PX - 12);
  }
}

function renderConfirmations() {
  const host = $('#confirm-list'); if (!host) return;
  const list = APPTS.filter((a) => a.status === 'unconfirmed' && a.date >= iso(TODAY)).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  host.innerHTML = list.length ? list.map((a) => {
    const p = petById(a.petId); const o = clientById(p.owner);
    return `<div class="confirm__row">
      <div class="confirm__when">${relDay(a.date)}<small>${fmtTime(a.start)}</small></div>
      ${petTile(p)}
      <div><strong>${esc(p.name)}</strong> <span class="muted">· ${esc(a.type)}</span><span class="row__sub">${esc(o.name)} · prefers ${CONTACT[o.contact].label}</span></div>
      <button class="btn btn--secondary btn--sm" type="button" data-action="confirm-appt" data-id="${a.id}">Mark confirmed</button></div>`;
  }).join('') : emptyState('Everything is confirmed', 'Appointments that clients have not yet confirmed will be listed here.');
}

/* ---- Staff ---- */
function viewStaffList() {
  const y = TODAY.getFullYear(), m = TODAY.getMonth();
  return `
  ${pageHead('Staff & Schedule', `${plural(STAFF.length, 'team member')} · attendance shown for ${fmtDate(TODAY, { month: 'long', year: 'numeric' })}`)}
  <div class="staff-grid">${STAFF.map((s) => {
    const t = monthTotals(s, y, m); const notes = scheduleNotes(s);
    return `<a class="card card--link staff-card" href="#/staff/${s.id}" aria-label="Open ${esc(s.name)}'s profile">
      <div class="staff-card__top"><span class="avatar" aria-hidden="true">${initials(s.name)}</span><div><h3>${esc(s.name)}</h3><span class="muted small">${esc(s.role)}</span></div></div>
      <dl><dt>Specialty</dt><dd>${esc(s.specialty)}</dd><dt>Works</dt><dd>${dayRange(s.days)}, ${hoursText(s)}</dd><dt>Notes</dt><dd>${esc(notes[0])}</dd></dl>
      <div class="staff-card__att">${badge(`Present ${plural(t.present, 'day')}`, 'green')}${badge(`Absent ${plural(t.absent, 'day')}`, t.absent ? 'red' : 'neutral')}</div></a>`;
  }).join('')}</div>`;
}

function viewStaff(id) {
  const s = staffById(id);
  if (!s) return viewNotFound('That staff profile could not be found.');
  if (!ui.staffMonth) ui.staffMonth = new Date(TODAY.getFullYear(), TODAY.getMonth(), 1);
  const ym = ui.staffMonth; const y = ym.getFullYear(), m = ym.getMonth();
  const t = monthTotals(s, y, m);
  const first = new Date(y, m, 1); const lead = (first.getDay() + 6) % 7; const dim = new Date(y, m + 1, 0).getDate();
  const label = { present: 'Present', absent: 'Absent', leave: 'Time off', scheduled: 'Scheduled', off: 'Not working' };
  const cells = [...Array(lead)].map(() => '<div class="att-day att-day--blank"></div>').concat([...Array(dim)].map((_, i) => {
    const d = new Date(y, m, i + 1); const st = attendance(s, d);
    return `<div class="att-day att-day--${st}"><b>${i + 1}</b><span>${label[st]}</span></div>`;
  })).join('');
  return `
  <a class="crumb" href="#/staff">${icon('back', 'icon--sm')}All staff</a>
  <section class="card record__hero"><span class="avatar avatar--lg" aria-hidden="true">${initials(s.name)}</span>
    <div style="flex:1;min-width:220px"><h1 id="page-title" tabindex="-1">${esc(s.name)}</h1><p class="muted">${esc(s.role)} · ${esc(s.specialty)}</p></div></section>
  <div class="record">
    <section class="card" aria-labelledby="h-att">
      <div class="card__head"><h2 id="h-att">${fmtDate(ym, { month: 'long', year: 'numeric' })} attendance</h2>
        <div class="cal-nav"><button class="icon-btn" type="button" data-staff-month="-1" aria-label="Previous month">${icon('chev-l')}</button><button class="icon-btn" type="button" data-staff-month="1" aria-label="Next month">${icon('chev-r')}</button></div></div>
      <div class="att-cal">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<div class="att-dow">${d}</div>`).join('')}${cells}</div>
      <div class="legend"><span><i style="background:var(--green-tint)"></i>Present</span><span><i style="background:var(--red-tint)"></i>Absent</span><span><i style="background:var(--sky-tint)"></i>Time off</span><span><i style="background:var(--surface)"></i>Scheduled</span><span><i style="border-style:dashed;background:var(--surface-2)"></i>Not working</span></div>
    </section>
    <div class="stack">
      <section class="card"><div class="card__head"><h2>Month summary</h2></div><div class="card__body">
        <dl class="payroll"><div><dt>Days scheduled</dt><dd class="num">${t.scheduled}</dd></div><div><dt>Days present</dt><dd class="num">${t.present}</dd></div>
          <div><dt>Absences</dt><dd class="num">${t.absent}</dd></div><div><dt>Time off</dt><dd class="num">${t.leave}</dd></div>
          <div><dt>Hours worked</dt><dd class="num">${t.hours}</dd></div><div><dt>Still to come</dt><dd class="num">${t.upcoming}</dd></div></dl></div></section>
      <section class="card"><div class="card__head"><h2>Regular schedule</h2></div><div class="card__body">
        <dl class="facts" style="grid-template-columns:1fr"><div><dt>Working days</dt><dd>${dayRange(s.days)}</dd></div><div><dt>Hours</dt><dd>${hoursText(s)}</dd></div>
          <div><dt>Notes and exceptions</dt><dd>${scheduleNotes(s).map((n) => `<span style="display:block;font-weight:600">${esc(n)}</span>`).join('')}</dd></div></dl></div></section>
    </div>
  </div>`;
}

function filteredStockItems() {
  const query = ui.stockQuery.trim().toLowerCase();
  return STOCK_ITEMS.filter((item) => {
    const matchesCategory = ui.stockCategory === 'all' || item.category === ui.stockCategory;
    const matchesQuery = !query || (item.name + ' ' + stockCategoryLabel(item.category)).toLowerCase().includes(query);
    return matchesCategory && matchesQuery && (!ui.stockLowOnly || item.quantity <= item.reorderAt);
  }).sort((a, b) => a.name.localeCompare(b.name));
}

function stockFiltersHtml() {
  return [{ id: 'all', label: 'All products' }].concat(STOCK_CATEGORIES).map((category) => {
    const count = category.id === 'all' ? STOCK_ITEMS.length : STOCK_ITEMS.filter((item) => item.category === category.id).length;
    return '<button class="stock-filter' + (ui.stockCategory === category.id ? ' is-active' : '') + '" type="button" data-stock-category="' + category.id + '" aria-pressed="' + (ui.stockCategory === category.id) + '">' +
      esc(category.label) + '<span>' + count + '</span></button>';
  }).join('');
}

function stockRowsHtml() {
  const items = filteredStockItems();
  if (!items.length) return '<tr><td colspan="7">' + emptyState('No products found', 'Try another category or search term.') + '</td></tr>';
  return items.map((item) => {
    const low = item.quantity <= item.reorderAt;
    const status = item.quantity === 0 ? 'Out of stock' : low ? 'Low stock' : 'In stock';
    const margin = item.price - item.cost;
    return '<tr><td><strong>' + esc(item.name) + '</strong><span class="sub muted small">' + esc(stockCategoryLabel(item.category)) + '</span></td>' +
      '<td class="right num">' + money(item.cost) + '</td><td class="right num">' + money(item.price) + '</td>' +
      '<td class="right num ' + (margin < 0 ? 'stock-margin--negative' : '') + '">' + money(margin) + '</td>' +
      '<td class="right"><strong class="num">' + item.quantity + '</strong><span class="sub muted small">Reorder at ' + item.reorderAt + '</span></td>' +
      '<td class="center">' + badge(status, item.quantity === 0 || low ? 'red' : 'green') + '</td><td class="right"><div class="stock-row-actions">' +
      '<button class="btn btn--primary btn--sm" type="button" data-action="record-stock-sale" data-id="' + item.id + '"' + (item.quantity === 0 ? ' disabled' : '') + '>Sell</button>' +
      '<button class="btn btn--secondary btn--sm" type="button" data-action="edit-stock-product" data-id="' + item.id + '">Edit</button></div></td></tr>';
  }).join('');
}

function refreshStockRows() {
  const rows = $('#stock-rows'); if (!rows) return;
  rows.innerHTML = stockRowsHtml();
  const count = $('#stock-count');
  if (count) count.textContent = 'Showing ' + filteredStockItems().length + ' of ' + STOCK_ITEMS.length + ' products';
}

function stockSalesRowsHtml() {
  const sales = [...STOCK_SALES].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  if (!sales.length) return '<tr><td colspan="6">' + emptyState('No product sales yet', 'Paid stock items appear here after their client invoice is settled.') + '</td></tr>';
  return sales.map((sale) => {
    const item = stockItemById(sale.stockId), client = clientById(sale.clientId);
    const invoice = INVOICES.find((entry) => entry.id === sale.invoiceId);
    return '<tr class="is-clickable" tabindex="0" data-invoice="' + sale.invoiceId + '" aria-label="Open invoice ' + sale.invoiceId + '">' +
      '<td>' + fmtFull(sale.date) + '</td><td><strong>' + esc(sale.itemName) + '</strong></td>' +
      '<td>' + esc(client?.name || 'Client record unavailable') + '</td><td class="right num">' + sale.qty + '</td>' +
      '<td class="right num">' + money(sale.unitPrice * sale.qty) + '</td><td class="center">' + (invoice ? invoiceBadge(invoice) : badge('Invoice unavailable', 'neutral')) + '</td></tr>';
  }).join('');
}

function viewStock() {
  const units = STOCK_ITEMS.reduce((sum, item) => sum + item.quantity, 0);
  const costValue = STOCK_ITEMS.reduce((sum, item) => sum + item.cost * item.quantity, 0);
  const retailValue = STOCK_ITEMS.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const lowItems = STOCK_ITEMS.filter((item) => item.quantity <= item.reorderAt);
  const actions = '<div class="stock-page-actions"><button class="btn btn--primary btn--lg" type="button" data-action="record-stock-sale">' + icon('card', 'icon--sm') +
    'Record a sale</button><button class="btn btn--secondary btn--lg" type="button" data-action="add-stock-product">' + icon('plus', 'icon--sm') + 'Add a product</button></div>';
  return pageHead('Stock', 'Track clinic products, stock levels and product sales.', actions) +
    '<section class="grid-4 stock-metrics" aria-label="Stock overview">' +
      '<article class="card stat"><span class="stat__label">Products</span><span class="stat__value num">' + STOCK_ITEMS.length + '</span><span class="stat__foot">Across ' + STOCK_CATEGORIES.length + ' categories</span></article>' +
      '<article class="card stat"><span class="stat__label">Units on hand</span><span class="stat__value num">' + units + '</span><span class="stat__foot">Individual sale units</span></article>' +
      '<article class="card stat"><span class="stat__label">Wholesale value</span><span class="stat__value num">' + money0(costValue) + '</span><span class="stat__foot">Current stock at purchase cost</span></article>' +
      '<article class="card stat"><span class="stat__label">Potential retail value</span><span class="stat__value num">' + money0(retailValue) + '</span><span class="stat__foot">Potential margin ' + money0(retailValue - costValue) + '</span></article></section>' +
    '<div class="stock-alert ' + (lowItems.length ? 'stock-alert--low' : 'stock-alert--clear') + '" role="status">' +
      icon(lowItems.length ? 'alert' : 'check') + '<span>' + (lowItems.length ? '<strong>' + lowItems.length + ' products</strong> are at or below their reorder level.' : 'All products are above their reorder levels.') + '</span>' +
      (lowItems.length ? '<button class="link-btn" type="button" data-action="show-low-stock">Review low stock</button>' : '') + '</div>' +
    '<section class="card stock-card" aria-labelledby="h-stock-products"><div class="card__head"><div><h2 id="h-stock-products">Products</h2><p class="muted small">Wholesale cost, clinic price and available quantity.</p></div>' +
      '<span class="muted small" id="stock-count">Showing ' + filteredStockItems().length + ' of ' + STOCK_ITEMS.length + ' products</span></div>' +
      '<div class="stock-controls"><div class="stock-filters" id="stock-categories" role="group" aria-label="Filter products by category">' + stockFiltersHtml() + '</div>' +
      '<div class="toolbar stock-toolbar"><div class="search">' + icon('search') + '<input class="input" id="stock-search" type="search" placeholder="Search products" value="' + esc(ui.stockQuery) + '" aria-label="Search products"></div>' +
      '<label class="stock-low-toggle"><input id="stock-low-only" type="checkbox"' + (ui.stockLowOnly ? ' checked' : '') + '>Low stock only</label></div></div>' +
      '<div class="table-wrap"><table class="table stock-table"><thead><tr><th>Product</th><th class="right">Wholesale</th><th class="right">Clinic price</th><th class="right">Margin / unit</th><th class="right">Available</th><th class="center">Status</th><th class="right">Actions</th></tr></thead><tbody id="stock-rows" aria-live="polite">' + stockRowsHtml() + '</tbody></table></div></section>' +
    '<section class="card stock-card stock-sales" aria-labelledby="h-stock-sales"><div class="card__head"><div><h2 id="h-stock-sales">Recent product sales</h2><p class="muted small">Paid product invoices appear here and reduce available stock.</p></div>' +
      '<div class="stock-sales-total"><span class="muted small">Collected today</span><strong class="num">' + money0(stockSalesRevenue(iso(TODAY))) + '</strong></div></div>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Product</th><th>Client</th><th class="right">Qty</th><th class="right">Sale total</th><th class="center">Invoice</th></tr></thead><tbody>' + stockSalesRowsHtml() + '</tbody></table></div></section>';
}

function stockProductDialog(id) {
  const item = id ? stockItemById(id) : null; if (id && !item) return;
  const v = item || { name: '', category: 'dry', cost: '', price: '', quantity: '', reorderAt: 5 };
  const options = STOCK_CATEGORIES.map((c) => '<option value="' + c.id + '"' + (v.category === c.id ? ' selected' : '') + '>' + esc(c.label) + '</option>').join('');
  openDialog('<div class="dlg-head"><div><h2>' + (item ? 'Edit product' : 'Add a product') + '</h2><p class="muted">Set purchase cost, clinic price and stock level.</p></div></div>' +
    '<form data-form="' + (item ? 'edit-stock' : 'add-stock') + '"' + (item ? ' data-id="' + item.id + '"' : '') + ' novalidate><div class="form-grid">' +
      '<div class="field span-2"><label for="stock-name">Product name</label><input class="input" id="stock-name" name="name" maxlength="100" value="' + esc(v.name) + '" required></div>' +
      '<div class="field"><label for="stock-category">Category</label><select class="input" id="stock-category" name="category" required>' + options + '</select></div>' +
      '<div class="field"><label for="stock-quantity">Quantity in stock</label><input class="input" id="stock-quantity" name="quantity" type="number" min="0" step="1" value="' + v.quantity + '" required></div>' +
      '<div class="field"><label for="stock-cost">Wholesale cost (' + esc(CURRENCY.trim()) + ')</label><input class="input" id="stock-cost" name="cost" type="number" min="0" step="0.01" value="' + v.cost + '" required></div>' +
      '<div class="field"><label for="stock-price">Clinic sale price (' + esc(CURRENCY.trim()) + ')</label><input class="input" id="stock-price" name="price" type="number" min="0" step="0.01" value="' + v.price + '" required></div>' +
      '<div class="field"><label for="stock-reorder">Low-stock alert at</label><input class="input" id="stock-reorder" name="reorderAt" type="number" min="0" step="1" value="' + v.reorderAt + '" required><span class="hint">Show a reminder when stock reaches this quantity.</span></div></div>' +
      '<div class="form-actions form-actions--end"><button class="btn btn--danger btn--lg" type="button" data-action="close-dialog">Cancel</button><button class="btn btn--primary btn--lg" type="submit">' +
      (item ? 'Save changes' : 'Add product') + '</button></div></form>', true);
}

function stockSaleDialog(id) {
  const available = STOCK_ITEMS.filter((item) => item.quantity > 0);
  if (!available.length) { toast('No products are currently in stock'); return; }
  const products = available.map((item) => '<option value="' + item.id + '"' + (item.id === id ? ' selected' : '') + '>' + esc(item.name) + ' · ' + item.quantity + ' available</option>').join('');
  const clients = [...CLIENTS].sort((a, b) => a.name.localeCompare(b.name)).map((c) => '<option value="' + c.id + '">' + esc(c.name) + '</option>').join('');
  openDialog('<div class="dlg-head"><div><h2>Record a product sale</h2><p class="muted">Paid sales reduce stock; unpaid products are recorded only on the invoice until payment.</p></div></div>' +
    '<form data-form="stock-sale" novalidate><div class="form-grid">' +
      '<div class="field span-2"><label for="stock-sale-product">Product</label><select class="input" id="stock-sale-product" name="product" required><option value="">Choose a product</option>' + products + '</select></div>' +
      '<div class="field"><label for="stock-sale-client">Client</label><select class="input" id="stock-sale-client" name="client" required><option value="">Choose a client</option>' + clients + '</select></div>' +
      '<div class="field"><label for="stock-sale-qty">Quantity</label><input class="input" id="stock-sale-qty" name="quantity" type="number" min="1" step="1" value="1" required><span class="hint" id="stock-sale-available">Select a product to see its available stock.</span></div>' +
      '<div class="field span-2"><label for="stock-sale-payment">Payment</label><select class="input" id="stock-sale-payment" name="payment"><option value="paid">Paid today</option><option value="due">Add to client balance</option></select></div>' +
      '<div class="stock-sale-preview span-2" id="stock-sale-preview" aria-live="polite">Choose a product to see the sale total.</div></div>' +
      '<div class="form-actions form-actions--end"><button class="btn btn--danger btn--lg" type="button" data-action="close-dialog">Cancel</button><button class="btn btn--primary btn--lg" type="submit">Record sale</button></div></form>', true);
  syncStockSaleDialog();
}

function syncStockSaleDialog() {
  const select = $('#stock-sale-product'); if (!select) return;
  const item = stockItemById(select.value), quantity = $('#stock-sale-qty');
  const available = $('#stock-sale-available'), preview = $('#stock-sale-preview');
  if (!item) { available.textContent = 'Select a product to see its available stock.'; preview.textContent = 'Choose a product to see the sale total.'; return; }
  quantity.max = item.quantity;
  if (Number(quantity.value) > item.quantity) quantity.value = item.quantity;
  available.textContent = item.quantity + ' available · ' + money(item.price) + ' each';
  preview.textContent = 'Sale total · ' + money(item.price * (Number(quantity.value) || 0));
}
function reminderWhatsAppUrl(reminder) {
  const client = clientById(reminder.clientId), pet = petById(reminder.petId);
  const number = client.phone.replace(/\D/g, '');
  const date = fmtFull(reminder.eventDate);
  const text = `Hello ${client.name}, this is ${CLINIC_NAME}. A reminder for ${pet.name}: ${reminder.title}, scheduled for ${date}.${reminder.note ? ` ${reminder.note}` : ''}`;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

function reminderRowHtml(reminder) {
  const client = clientById(reminder.clientId), pet = petById(reminder.petId);
  const status = reminderStatus(reminder);
  const tone = status === 'Overdue' ? 'red' : status === 'Due today' ? 'sky' : status === 'Sent' ? 'green' : 'neutral';
  return `<article class="reminder-row ${reminder.sentOn ? 'reminder-row--sent' : ''}">
    <div class="reminder-row__date"><strong>${fmtShort(reminder.sendDate)}</strong><span>${reminder.timing === 'day-before' ? 'One day before' : 'Same day'}</span></div>
    ${petTile(pet, 'sm')}
    <div class="reminder-row__details"><h3>${esc(reminder.title)}</h3><p>${esc(pet.name)} · ${esc(client.name)} · Visit date ${fmtFull(reminder.eventDate)}</p>${reminder.note ? `<p class="muted small">${esc(reminder.note)}</p>` : ''}</div>
    <span>${badge(status, tone)}</span>
    <div class="reminder-row__actions">${reminder.sentOn ? '' : `<a class="btn btn--primary btn--sm" href="${esc(reminderWhatsAppUrl(reminder))}" target="_blank" rel="noopener noreferrer" aria-label="Open WhatsApp message for ${esc(client.name)}">${icon('chat', 'icon--sm')}WhatsApp</a><button class="btn btn--secondary btn--sm" type="button" data-action="mark-reminder-sent" data-id="${reminder.id}">Mark sent</button>`}</div>
  </article>`;
}

function reminderListHtml(list, empty = 'No reminders yet. Add one from a patient profile or use Add reminder.') {
  const sorted = [...list].sort((a, b) => a.sendDate.localeCompare(b.sendDate) || a.eventDate.localeCompare(b.eventDate));
  return sorted.length ? `<div class="reminder-list">${sorted.map(reminderRowHtml).join('')}</div>` : emptyState('No reminders to show', empty);
}

function renderCalendarReminders() {
  const host = $('#calendar-reminder-list'); if (!host) return;
  const upcoming = REMINDERS.filter((r) => !r.sentOn).slice(0, 4);
  host.innerHTML = reminderListHtml(upcoming, 'Add reminders to patient profiles to see them here.');
}

function viewReminders() {
  const pending = REMINDERS.filter((r) => !r.sentOn).length;
  const sent = REMINDERS.filter((r) => r.sentOn).length;
  return `${pageHead('Reminders', 'Prepare client follow-ups and send them through WhatsApp', '<button class="btn btn--primary btn--lg" type="button" data-action="add-reminder">Add reminder</button>')}
    <section class="card reminder-card"><div class="card__head"><div><h2>Client reminders</h2><p class="muted small">Choose one day before or the same day. WhatsApp opens with a message ready for review.</p></div></div>
      <div class="summary reminder-summary"><div><strong>${pending}</strong><span>Pending</span></div><div><strong>${REMINDERS.filter((r) => !r.sentOn && reminderStatus(r) === 'Due today').length}</strong><span>Due today</span></div><div><strong>${sent}</strong><span>Marked sent</span></div></div>
      <div class="reminder-card__body">${reminderListHtml(REMINDERS)}</div>
    </section>`;
}

function reminderDialog({ clientId = '', petId = '' } = {}) {
  const clients = [...CLIENTS].sort((a, b) => a.name.localeCompare(b.name));
  const client = clientById(clientId);
  const pets = client ? petsOf(client.id) : [];
  const clientOptions = clients.map((c) => `<option value="${c.id}" ${c.id === clientId ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  const petOptions = pets.map((p) => `<option value="${p.id}" ${p.id === petId ? 'selected' : ''}>${esc(p.name)} · ${esc(p.breed)}</option>`).join('');
  openDialog(`<div class="dlg-head"><div><h2>Add a reminder</h2><p class="muted">Choose when the clinic should contact the client.</p></div></div>
    <form data-form="reminder" novalidate data-client-locked="${clientId ? 'true' : 'false'}" data-pet-locked="${petId ? 'true' : 'false'}">
      <div class="form-grid">
        <div class="field"><label for="reminder-client">Client</label><select class="input" id="reminder-client" name="client" required ${clientId ? 'disabled' : ''}><option value="">Choose a client</option>${clientOptions}</select></div>
        <div class="field"><label for="reminder-pet">Patient</label><select class="input" id="reminder-pet" name="pet" required ${petId ? 'disabled' : ''}><option value="">Choose a patient</option>${petOptions}</select></div>
        <div class="field span-2"><label for="reminder-title">Reminder name / reason</label><input class="input" id="reminder-title" name="title" placeholder="e.g. Vaccine booster" required></div>
        <div class="field"><label for="reminder-event-date">Visit or due date</label><input class="input" id="reminder-event-date" name="eventDate" type="date" min="${iso(TODAY)}" value="${iso(addDays(TODAY, 7))}" required></div>
        <div class="field"><label for="reminder-timing">Send reminder</label><select class="input" id="reminder-timing" name="timing"><option value="day-before">One day before</option><option value="same-day">On the same day</option></select></div>
        <div class="field span-2"><label for="reminder-note">Message note <span class="muted" style="font-weight:400">(optional)</span></label><textarea class="input" id="reminder-note" name="note" rows="2" placeholder="Add a short detail for the client"></textarea></div>
      </div>
      <p class="hint">WhatsApp opens a prefilled message. The clinic team reviews and sends it in WhatsApp, then marks it sent here.</p>
      <div class="form-actions form-actions--end"><button class="btn btn--danger btn--lg" type="button" data-action="close-dialog">Cancel</button><button class="btn btn--primary btn--lg" type="submit">Save reminder</button></div>
    </form>`, true);
}

function syncReminderPatient() {
  const form = $('[data-form="reminder"]'), petSelect = $('#reminder-pet');
  if (!form || !petSelect || form.dataset.petLocked === 'true') return;
  const clientId = $('#reminder-client').value;
  petSelect.innerHTML = '<option value="">Choose a patient</option>' + (clientId ? petsOf(clientId).map((pet) => `<option value="${pet.id}">${esc(pet.name)} · ${esc(pet.breed)}</option>`).join('') : '');
}

function viewNotFound(msg = 'The page you opened does not exist.') {
  return `${pageHead('Page not found', '')}<section class="card">${emptyState('We could not find that', msg, '<a class="btn btn--primary" href="#/dashboard" style="text-decoration:none">Back to the dashboard</a>')}</section>`;
}

function viewLoading() {
  return `<div class="skeleton" style="height:40px;width:260px;margin-bottom:24px"></div>
    <div class="grid-3"><div class="skeleton" style="height:150px"></div><div class="skeleton" style="height:150px"></div><div class="skeleton" style="height:150px"></div></div>
    <div class="skeleton" style="height:76px;margin-top:16px"></div><div class="skeleton" style="height:320px;margin-top:16px"></div>`;
}

/* 5. DIALOGS + FORMS ====================================================== */
const dlg = $('#dialog');
function openDialog(html, wide = false) {
  dlg.classList.toggle('dialog--wide', wide);          // the invoice pop-up uses the wider size
  dlg.innerHTML = `<div class="dialog__body">${html}</div>`;
  if (!dlg.open) dlg.showModal();
}
function closeDialog() { if (dlg.open) dlg.close(); }
dlg.addEventListener('click', (e) => { if (e.target === dlg) closeDialog(); });

function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast'; el.innerHTML = `${icon('check')}<span>${esc(msg)}</span>`;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

function showErrors(form, errors) {
  $$('.form-error', form).forEach((e) => e.remove());
  $$('[aria-invalid]', form).forEach((e) => e.removeAttribute('aria-invalid'));
  if (!errors.length) return false;
  const box = document.createElement('div'); box.className = 'form-error'; box.setAttribute('role', 'alert');
  box.innerHTML = `Fix ${errors.length === 1 ? 'this' : 'these'} before saving:<ul>${errors.map((e) => `<li>${esc(e.msg)}</li>`).join('')}</ul>`;
  form.prepend(box);
  errors.forEach((e) => e.field && e.field.setAttribute('aria-invalid', 'true'));
  (errors[0].field || box).focus?.();
  return true;
}

function validateClient(form) {
  const f = form.elements; const errors = [];
  if (!f.name.value.trim()) errors.push({ field: f.name, msg: 'Enter the client\'s full name.' });
  if (!f.phone.value.trim()) errors.push({ field: f.phone, msg: 'Enter a phone number.' });
  if (!/^\S+@\S+\.\S+$/.test(f.email.value.trim())) errors.push({ field: f.email, msg: 'Enter a valid email address, such as name@example.com.' });
  return errors;
}

function bookingDialog(presetPet, presetDate) {
  const pets = [...CLIENTS].sort((a, b) => a.name.localeCompare(b.name));
  const date = presetDate || iso(ui.cal.view === 'month' ? TODAY : ui.cal.anchor);
  openDialog(`<h2>Book an appointment</h2><p class="muted">Pick the patient, then the time and clinician.</p>
  <form data-form="book" novalidate>
    <div class="form-grid">
      <div class="field span-2"><label for="b-pet">Patient</label><select class="input" id="b-pet" name="pet" required><option value="">Choose a patient</option>
        ${pets.map((c) => petsOf(c.id).length ? `<optgroup label="${esc(c.name)}">${petsOf(c.id).map((p) => `<option value="${p.id}" ${p.id === presetPet ? 'selected' : ''}>${esc(p.name)} (${esc(p.breed)})</option>`).join('')}</optgroup>` : '').join('')}</select></div>
      <div class="field"><label for="b-date">Date</label><input class="input" id="b-date" name="date" type="date" value="${date}" required></div>
      <div class="field"><label for="b-time">Start time</label><input class="input" id="b-time" name="time" type="time" step="300" value="09:00" required></div>
      <div class="field"><label for="b-type">Reason for visit</label><select class="input" id="b-type" name="type">${[...APPT_TYPES.map((t) => t[0]), 'Emergency visit'].map((t) => `<option>${t}</option>`).join('')}</select></div>
      <div class="field"><label for="b-dur">Length</label><select class="input" id="b-dur" name="dur">${[15, 20, 30, 45, 60, 90].map((d) => `<option value="${d}" ${d === 30 ? 'selected' : ''}>${d} minutes</option>`).join('')}</select></div>
      <div class="field span-2"><label for="b-vet">Clinician</label><select class="input" id="b-vet" name="vet">${STAFF.filter((s) => s.vet).map((s) => `<option value="${s.id}">${esc(s.name)}, ${esc(s.specialty)}</option>`).join('')}</select></div>
      <div class="field span-2"><label for="b-notes">Notes <span class="muted" style="font-weight:400">(optional)</span></label><textarea class="input" id="b-notes" name="notes" rows="2"></textarea></div>
      <label class="check span-2"><input type="checkbox" name="confirmed"> Client has already confirmed this time</label>
    </div>
    <div class="form-actions"><button class="btn btn--primary btn--lg" type="submit">Book appointment</button><button class="btn btn--danger btn--lg" type="button" data-action="close-dialog">Cancel</button></div>
  </form>`);
}

function patientDialog(ownerId) {
  openDialog(`<h2>Register a patient</h2><p class="muted">Add a pet to an existing client. Allergies and conditions can be added later too.</p>
  <form data-form="register" novalidate>
    <div class="form-grid">
      <div class="field span-2"><label for="r-owner">Owner</label><select class="input" id="r-owner" name="owner" required><option value="">Choose a client</option>
        ${[...CLIENTS].sort((a, b) => a.name.localeCompare(b.name)).map((c) => `<option value="${c.id}" ${c.id === ownerId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
      <div class="field"><label for="r-name">Pet's name</label><input class="input" id="r-name" name="name" autocomplete="off" required></div>
      <div class="field"><label for="r-species">Species</label><select class="input" id="r-species" name="species"><option>Dog</option><option>Cat</option></select></div>
      <div class="field"><label for="r-breed">Breed</label><input class="input" id="r-breed" name="breed" autocomplete="off" required></div>
      <div class="field"><label for="r-sex">Sex</label><select class="input" id="r-sex" name="sex"><option>Female, spayed</option><option>Male, neutered</option><option>Female</option><option>Male</option></select></div>
      <div class="field"><label for="r-born">Date of birth</label><input class="input" id="r-born" name="born" type="date" max="${iso(TODAY)}" required></div>
      <div class="field"><label for="r-weight">Weight (kg)</label><input class="input" id="r-weight" name="weight" type="number" min="0.1" step="0.1" required></div>
      <div class="field"><label for="r-blood">Blood type <span class="muted" style="font-weight:400">(if known)</span></label><input class="input" id="r-blood" name="blood" placeholder="e.g. DEA 1.1 positive"></div>
      <div class="field"><label for="r-allergy">Specific allergies</label><input class="input" id="r-allergy" name="allergies" placeholder="e.g. Penicillin (facial swelling)"><span class="hint">Separate several with a semicolon.</span></div>
      <div class="field span-2"><label for="r-chronic">Specific chronic conditions</label><input class="input" id="r-chronic" name="chronic" placeholder="e.g. Diabetes mellitus, insulin-dependent"><span class="hint">Separate several with a semicolon.</span></div>
    </div>
    <div class="form-actions"><button class="btn btn--primary btn--lg" type="submit">Register patient</button><button class="btn btn--danger btn--lg" type="button" data-action="close-dialog">Cancel</button></div>
  </form>`);
}

/* Diagnostic preview: opens a saved test or imaging study, with its PDF report when one was uploaded */
function diagnosticViewDialog(id) {
  const hit = PETS.flatMap((p) => (p.diagnostics || []).map((d) => ({ p, d }))).find((x) => x.d.id === id);
  if (!hit) return;
  const { p, d } = hit;
  openDialog(`
  <div class="dlg-head">
    <div><h2>${esc(d.name)}</h2><p class="muted">${esc(p.name)} · ${fmtFull(d.date)}</p></div>
    ${badge(`${d.category === 'lab' ? 'Lab' : 'Imaging'} · ${d.type}`)}
  </div>
  <dl class="detail-list"><dt>Category</dt><dd>${DIAG_LABEL[d.category]}</dd>
    <dt>Findings</dt><dd>${esc(d.findings)}</dd>
    <dt>Diagnosis</dt><dd>${esc(d.diagnosis)}</dd></dl>
  ${d.file
    ? `<h3 style="margin:24px 0 0">Report preview</h3>
       <iframe class="diag-frame" src="${esc(d.file.url)}" title="Preview of ${esc(d.file.name)}"></iframe>
       <p class="muted small" style="margin-top:8px">${esc(d.file.name)} · ${fileSize(d.file.size)}. If the preview does not load, open the PDF in a new tab.</p>`
    : '<div class="send-note">No report is attached to this entry.</div>'}
  <div class="form-actions form-actions--end">
    <button class="btn btn--secondary btn--lg" type="button" data-action="close-dialog">Close</button>
    ${d.file ? `<a class="btn btn--primary btn--lg" href="${esc(d.file.url)}" target="_blank" rel="noopener">Open PDF in new tab</a>` : ''}
  </div>`, true);
}

/* Diagnostic pop-up: adds a lab test or imaging study to a patient's record */
const diagTypeOptions = (cat) => DIAG_TYPES[cat].map((t) => `<option>${t}</option>`).join('');

function diagnosticDialog(petId) {
  const p = petById(petId); if (!p) return;
  openDialog(`
  <div class="dlg-head">
    <div><h2>Add Diagnostic Technique</h2><p class="muted">Record a lab test or imaging study done for ${esc(p.name)}.</p></div>
    ${petTile(p)}
  </div>
  <form data-form="diagnostic" data-pet="${p.id}" novalidate>
    <div class="form-grid">
      <div class="field span-2"><span class="label" id="lbl-dcat">Category</span>
        <div class="radio-row" role="radiogroup" aria-labelledby="lbl-dcat">
          ${Object.entries(DIAG_LABEL).map(([k, v], i) => `<label class="radio-pill"><input type="radio" name="category" value="${k}" ${i === 0 ? 'checked' : ''}><span>${v}</span></label>`).join('')}
        </div></div>
      <div class="field"><label for="d-type">Type</label><select class="input" id="d-type" name="type">${diagTypeOptions('lab')}</select></div>
      <div class="field"><label for="d-date">Date</label><input class="input" id="d-date" name="date" type="date" max="${iso(TODAY)}" value="${iso(TODAY)}" required></div>
      <div class="field span-2"><label for="d-name">Name of the test or technique</label><input class="input" id="d-name" name="name" autocomplete="off" placeholder="e.g. Complete blood count, or Left elbow, lateral view" required></div>
      <div class="field span-2"><label for="d-findings">Findings</label><textarea class="input" id="d-findings" name="findings" rows="3" placeholder="What the test or images showed" required></textarea></div>
      <div class="field span-2"><label for="d-diagnosis">Diagnosis</label><input class="input" id="d-diagnosis" name="diagnosis" autocomplete="off" placeholder="e.g. Chronic kidney disease, IRIS stage 2 (or Pending)" required></div>
      <div class="field span-2"><label for="d-file">Report or images (PDF) <span class="muted" style="font-weight:400">(optional)</span></label>
        <input class="input" id="d-file" name="file" type="file" accept="application/pdf,.pdf"><span class="hint">PDF only, up to 10 MB. Use it for the lab report or the X-ray images.</span></div>
    </div>
    <div class="form-actions form-actions--end">
      <button class="btn btn--danger btn--lg" type="button" data-action="close-dialog">Cancel</button>
      <button class="btn btn--primary btn--lg" type="submit">Add to record</button>
    </div>
  </form>`);
}

/* Vaccine pop-up: adds a dose to a patient's vaccination history */
function vaccineDialog(petId) {
  const p = petById(petId); if (!p) return;
  const names = p.species === 'Dog' ? ['Rabies', 'DHPP', 'Bordetella', 'Leptospirosis', 'Lyme', 'Canine influenza'] : ['Rabies', 'FVRCP', 'FeLV'];
  const oneYear = iso(addDays(TODAY, 365));
  openDialog(`
  <div class="dlg-head">
    <div><h2>Add a vaccine</h2><p class="muted">Record a vaccine given to ${esc(p.name)} and when the next dose is due.</p></div>
    ${petTile(p)}
  </div>
  <form data-form="vaccine" data-pet="${p.id}" novalidate>
    <div class="form-grid">
      <div class="field span-2"><label for="v-name">Vaccine name</label>
        <input class="input" id="v-name" name="name" list="vaccine-names" autocomplete="off" placeholder="e.g. Rabies" required>
        <datalist id="vaccine-names">${names.map((n) => `<option value="${n}"></option>`).join('')}</datalist></div>
      <div class="field"><label for="v-given">Date given</label><input class="input" id="v-given" name="given" type="date" max="${iso(TODAY)}" value="${iso(TODAY)}" required></div>
      <div class="field"><label for="v-next">Next due</label><input class="input" id="v-next" name="due" type="date" value="${oneYear}" required><span class="hint">Set to one year after the date given. Change it if needed.</span></div>
    </div>
    <div class="form-actions form-actions--end">
      <button class="btn btn--danger btn--lg" type="button" data-action="close-dialog">Cancel</button>
      <button class="btn btn--primary btn--lg" type="submit">Add vaccine</button>
    </div>
  </form>`);
}

/* Consult pop-up: adds a visit to a patient's consultation history */
function medRowHtml() {
  return `<div class="line" data-med>
    <input class="input" name="med" aria-label="Medication name" placeholder="e.g. Meloxicam 1.5 mg" autocomplete="off">
    <input class="input" name="dose" aria-label="Dose" placeholder="e.g. 1 tablet twice daily" autocomplete="off">
    <input class="input num" name="days" aria-label="Course length in days (optional)" type="number" min="1" step="1" inputmode="numeric" placeholder="Optional">
    <button class="icon-btn" type="button" data-action="remove-med" aria-label="Remove medication" title="Remove medication">${icon('trash')}</button>
  </div>`;
}

function consultDialog(petId) {
  const p = petById(petId); if (!p) return;
  openDialog(`
  <div class="dlg-head">
    <div><h2>Add a consult</h2><p class="muted">Add the visit to ${esc(p.name)}'s consultation history.</p></div>
    ${petTile(p)}
  </div>
  <form data-form="consult" data-pet="${p.id}" novalidate>
    <div class="form-grid">
      <div class="field"><label for="c-date">Date</label><input class="input" id="c-date" name="date" type="date" max="${iso(TODAY)}" value="${iso(TODAY)}" required></div>
      <div class="field"><label for="c-vet">Clinician</label><select class="input" id="c-vet" name="vet">${STAFF.filter((s) => s.vet).map((s) => `<option value="${s.id}" ${s.id === SIGNED_IN_ID ? 'selected' : ''}>${esc(s.name)}, ${esc(s.specialty)}</option>`).join('')}</select></div>
      <div class="field span-2"><label for="c-reason">Reason for visit</label><input class="input" id="c-reason" name="reason" autocomplete="off" placeholder="e.g. Limping after walks" required></div>
      <div class="field span-2"><label for="c-outcome">Outcome</label><textarea class="input" id="c-outcome" name="outcome" rows="3" placeholder="Findings, diagnosis and what was done" required></textarea></div>
    </div>

    <h3 style="margin:24px 0 8px">Medication <span class="muted" style="font-weight:400">(optional)</span></h3>
    <div class="inv-items inv-items--meds">
      <div class="lines-head" aria-hidden="true"><span>Medication</span><span>Dose</span><span>Days (optional)</span><span></span></div>
      <div class="lines" id="meds">${medRowHtml()}</div>
      <div class="inv-items__foot">
        <button class="link-btn" type="button" data-action="add-med">${icon('plus', 'icon--sm')}Add another medication</button>
        <p class="hint small muted">List each medicine given or prescribed at this visit. Days is the length of the course; leave it empty for a single dose.</p>
      </div>
    </div>

    <div class="form-actions form-actions--end">
      <button class="btn btn--danger btn--lg" type="button" data-action="close-dialog">Cancel</button>
      <button class="btn btn--primary btn--lg" type="submit">Add consult</button>
    </div>
  </form>`, true);
}

function apptDialog(id) {
  const a = APPTS.find((x) => x.id === id); if (!a) return;
  const p = petById(a.petId); const o = clientById(p.owner);
  const isToday = a.date === iso(TODAY);
  const actions = [];
  if (a.status === 'unconfirmed') actions.push(`<button class="btn btn--primary btn--lg" type="button" data-action="appt-status" data-id="${a.id}" data-status="confirmed">Mark confirmed</button>`);
  if ((a.status === 'confirmed' || a.status === 'unconfirmed' || a.status === 'checked-in') && isToday) actions.push(`<button class="btn btn--primary btn--lg" type="button" data-action="start-visit" data-id="${a.id}">Start visit</button>`);
  if (a.status === 'in-progress') actions.push(`<button class="btn btn--primary btn--lg" type="button" data-action="open-active-patient" data-id="${a.id}">Open patient record</button><button class="btn btn--secondary btn--lg" type="button" data-action="end-visit" data-id="${a.id}">End visit</button>`);
  if (a.status !== 'completed' && a.status !== 'cancelled') actions.push(`<button class="btn btn--danger btn--lg" type="button" data-action="appt-status" data-id="${a.id}" data-status="cancelled">Cancel appointment</button>`);
  actions.push('<button class="btn btn--secondary btn--lg" type="button" data-action="close-dialog">Close</button>');
  openDialog(`<div class="who" style="margin-bottom:8px">${petTile(p, 'lg')}<div><h2>${esc(p.name)}</h2><p class="muted">${esc(a.type)}</p></div></div>
    <p>${apptBadge(a)}</p>
    <dl class="detail-list"><dt>When</dt><dd>${fmtDate(parseISO(a.date), { weekday: 'long', month: 'long', day: 'numeric' })}, ${fmtTime(a.start)} – ${fmtTime(fromMin(Math.min(1439, toMin(a.start) + a.dur)))}</dd>
      <dt>Clinician</dt><dd>${esc(staffById(a.vetId).name)}</dd>
      <dt>Owner</dt><dd><a href="#/clients/${o.id}" data-action="close-dialog">${esc(o.name)}</a>, prefers ${CONTACT[o.contact].label}</dd>
      <dt>Patient</dt><dd><a href="#/patients/${p.id}" data-action="close-dialog">Open ${esc(p.name)}'s record</a></dd>
      ${a.notes ? `<dt>Notes</dt><dd>${esc(a.notes)}</dd>` : ''}</dl>
    <div class="form-actions">${actions.join('')}</div>`);
}

/* Invoice pop-up: create form, preview, and saving */
let invoiceDraft = null;   // form values kept while the preview is open

function invoiceDialog(draft = {}) {
  const items = draft.items?.length ? draft.items : [{}];
  const terms = String(draft.terms ?? 14);
  openDialog(`
  <div class="dlg-head">
    <div><h2>Create an invoice</h2><p class="muted">Add the details to your clinic workspace.</p></div>
    <span class="badge badge--neutral" title="Invoice number">${esc(nextInvoiceId())}</span>
  </div>
  <form data-form="invoice" novalidate>
    <div class="form-grid">
      <div class="field"><label for="inv-client">Client</label>
        <select class="input" id="inv-client" name="client" required><option value="">Choose a client</option>
          ${[...CLIENTS].sort((a, b) => a.name.localeCompare(b.name)).map((c) => `<option value="${c.id}" ${c.id === draft.clientId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
      <div class="field"><label for="inv-pet">Patient <span class="muted" style="font-weight:400">(optional)</span></label><select class="input" id="inv-pet" name="pet"></select></div>
      <div class="field"><label for="inv-terms">Payment due</label>
        <select class="input" id="inv-terms" name="terms">${[['0', 'On receipt'], ['7', 'In 7 days'], ['14', 'In 14 days'], ['30', 'In 30 days']].map(([v, t]) => `<option value="${v}" ${v === terms ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    </div>

    <h3 style="margin:24px 0 8px">Invoice items</h3>
    <div class="inv-items">
      <div class="lines-head" aria-hidden="true"><span>Stock product or custom item</span><span>Amount / qty (optional)</span><span>Price (${esc(CURRENCY.trim())})</span><span></span></div>
      <div class="lines" id="lines">${items.map(lineRowHtml).join('')}</div>
      <div class="inv-items__foot">
        <button class="link-btn" type="button" data-action="add-line">${icon('plus', 'icon--sm')}Add another item</button>
        <p class="hint small muted">Choose an in-stock product to fill its name and price, or select Custom item and type freely. Stock products are deducted only when the invoice is paid.</p>
      </div>
    </div>

    <p class="inv-total">Total · <span class="num" id="invoice-total">${money(0)}</span></p>
    <div class="send-note" id="send-note"></div>

    <div class="form-actions form-actions--end">
      <button class="btn btn--danger btn--lg" type="button" data-action="close-dialog">Cancel</button>
      <button class="btn btn--secondary btn--lg" type="button" data-action="preview-invoice">Preview &amp; send</button>
      <button class="btn btn--primary btn--lg" type="submit">Create an invoice</button>
    </div>
  </form>`, true);
  syncInvoiceClient(draft.petId);
  recalcInvoice();
}

// Read-only items table, shared by the draft preview and the saved-invoice preview.
function invoiceItemsTable(items) {
  return `<div class="table-wrap" style="margin-top:16px"><table class="table table--tight">
    <thead><tr><th>Item</th><th class="right">Qty</th><th class="right">Price</th><th class="right">Total</th></tr></thead>
    <tbody>${items.map((l) => `<tr><td>${esc(l.desc)}</td><td class="right num">${l.qty}</td><td class="right num">${money(l.price)}</td><td class="right num">${money(l.price * l.qty)}</td></tr>`).join('')}</tbody></table></div>`;
}

// Opens a saved invoice from the list (or a client's profile) as a read-only preview.
function invoiceViewDialog(id) {
  const inv = INVOICES.find((i) => i.id === id); if (!inv) return;
  const c = clientById(inv.clientId); const m = CONTACT[c.contact];
  const pet = inv.petId ? petById(inv.petId) : null;
  const where = c.contact === 'email' ? c.email : c.phone;
  const actions = ['<button class="btn btn--secondary btn--lg" type="button" data-action="close-dialog">Close</button>'];
  if (!inv.paidOn) actions.push(`<button class="btn btn--secondary btn--lg" type="button" data-action="record-payment" data-id="${inv.id}">Mark paid</button>`);
  actions.push(`<button class="btn btn--primary btn--lg" type="button" data-action="send-saved-invoice" data-id="${inv.id}">${inv.sent ? 'Resend' : 'Send'} via ${m.label}</button>`);
  openDialog(`
  <div class="dlg-head">
    <div><h2>${esc(inv.id)}</h2><p class="muted">Issued ${fmtFull(inv.date)}</p></div>
    ${invoiceBadge(inv)}
  </div>
  <dl class="detail-list"><dt>Client</dt><dd><a href="#/clients/${c.id}" data-action="close-dialog">${esc(c.name)}</a></dd>
    ${pet ? `<dt>Patient</dt><dd>${esc(pet.name)}</dd>` : ''}
    <dt>Payment due</dt><dd>${fmtFull(inv.due)}</dd>
    ${inv.paidOn ? `<dt>Paid on</dt><dd>${fmtFull(inv.paidOn)}</dd>` : ''}
    ${inv.sent ? `<dt>Sent</dt><dd>By ${CONTACT[inv.sent].label}</dd>` : ''}</dl>
  ${invoiceItemsTable(inv.items)}
  <div class="invoice-total"><span class="muted" style="font-weight:700">Invoice total</span><strong class="num">${money(invoiceTotal(inv))}</strong></div>
  <div class="send-note">${icon(m.icon)}<span>${esc(c.name)} prefers <strong>${m.label}</strong> (${esc(where)}).</span></div>
  <div class="form-actions form-actions--end">${actions.join('')}</div>`, true);
}

function invoicePreviewDialog(d) {
  const m = CONTACT[d.client.contact];
  const where = d.client.contact === 'email' ? d.client.email : d.client.phone;
  const pet = d.petId ? petById(d.petId) : null;
  const dueLabel = d.terms === 0 ? 'On receipt' : fmtFull(iso(addDays(TODAY, d.terms)));
  openDialog(`
  <div class="dlg-head">
    <div><h2>Preview invoice</h2><p class="muted">Check the details before sending.</p></div>
    <span class="badge badge--neutral">${esc(nextInvoiceId())}</span>
  </div>
  <dl class="detail-list"><dt>Client</dt><dd>${esc(d.client.name)}</dd>
    ${pet ? `<dt>Patient</dt><dd>${esc(pet.name)}</dd>` : ''}<dt>Payment due</dt><dd>${dueLabel}</dd></dl>
  ${invoiceItemsTable(d.items)}
  <div class="invoice-total"><span class="muted" style="font-weight:700">Invoice total</span><strong class="num">${money(invoiceTotal({ items: d.items }))}</strong></div>
  <div class="send-note">${icon(m.icon)}<span>${esc(d.client.name)} prefers <strong>${m.label}</strong>. It will be sent to ${esc(where)}.</span></div>
  <div class="form-actions form-actions--end">
    <button class="btn btn--secondary btn--lg" type="button" data-action="back-to-invoice">Back to edit</button>
    <button class="btn btn--primary btn--lg" type="button" data-action="send-invoice">Send via ${m.label}</button>
  </div>`, true);
}

function recalcInvoice() {
  let total = 0;
  $$('[data-line]').forEach((row) => {
    const price = parseFloat($('[name=price]', row).value) || 0;
    const qtyRaw = $('[name=qty]', row).value;
    total += price * (qtyRaw === '' ? 1 : parseFloat(qtyRaw) || 0);
  });
  const el = $('#invoice-total'); if (el) el.textContent = money(total);
}

function syncInvoiceClient(selectedPet = '') {
  const sel = $('#inv-client'); if (!sel) return;
  const c = clientById(sel.value);
  $('#inv-pet').innerHTML = '<option value="">No patient selected</option>' +
    (c ? petsOf(c.id).map((p) => `<option value="${p.id}" ${p.id === selectedPet ? 'selected' : ''}>${esc(p.name)}</option>`).join('') : '');
  const note = $('#send-note');
  if (c) {
    const m = CONTACT[c.contact];
    note.innerHTML = `${icon(m.icon)}<span>${esc(c.name)} prefers <strong>${m.label}</strong>. The invoice goes to ${esc(c.contact === 'email' ? c.email : c.phone)}.</span>`;
  } else {
    note.innerHTML = `${icon('send')}<span>Choose a client to see how this invoice will be sent.</span>`;
  }
}

// Reads and validates the pop-up form. Returns the values plus any errors.
function readInvoiceForm(form) {
  const errors = [];
  const client = clientById(form.elements.client.value);
  if (!client) errors.push({ field: form.elements.client, msg: 'Choose the client this invoice is for.' });
  const items = [];
  $$('[data-line]', form).forEach((row) => {
    const desc = $('[name=desc]', row).value.trim(); const priceRaw = $('[name=price]', row).value; const qtyRaw = $('[name=qty]', row).value;
    const stockId = $('[name=stock]', row).value || null; const stockItem = stockId ? stockItemById(stockId) : null;
    if (!desc && priceRaw === '' && qtyRaw === '' && !stockId) return;         // ignore untouched rows
    if (!desc) errors.push({ field: $('[name=desc]', row), msg: 'Describe each item that has a price.' });
    if (priceRaw === '' || Number(priceRaw) < 0) errors.push({ field: $('[name=price]', row), msg: `Enter a price for "${desc || 'the item'}".` });
    if (qtyRaw !== '' && !(Number(qtyRaw) > 0)) errors.push({ field: $('[name=qty]', row), msg: `Amount for "${desc}" must be more than zero, or left empty.` });
    const qty = qtyRaw === '' ? 1 : Number(qtyRaw);
    if (stockId && !stockItem) errors.push({ field: $('[name=stock]', row), msg: 'This stock product is no longer available.' });
    else if (stockItem && (!Number.isInteger(qty) || qty > stockItem.quantity)) errors.push({ field: $('[name=qty]', row), msg: `Choose a whole number of ${esc(desc)} units, up to ${stockItem.quantity} currently available.` });
    items.push({ desc, price: Number(priceRaw), qty, stockId });
  });
  if (!items.length && !errors.length) errors.push({ field: $('[name=desc]', form), msg: 'Add at least one line item.' });
  const stockError = stockPaymentError({ items });
  if (stockError) errors.push({ field: $('[name=stock]', form), msg: stockError });
  return { errors, client, items, petId: form.elements.pet.value || null, terms: Number(form.elements.terms.value) };
}

function stockPaymentError(inv) {
  const needed = new Map();
  inv.items.filter((line) => line.stockId).forEach((line) => needed.set(line.stockId, (needed.get(line.stockId) || 0) + line.qty));
  for (const [id, qty] of needed) {
    const item = stockItemById(id);
    if (!item || qty > item.quantity) return item
      ? `Cannot mark paid: only ${item.quantity} ${item.name} unit${item.quantity === 1 ? '' : 's'} remain in stock.`
      : 'Cannot mark paid: a linked stock product is no longer available.';
  }
  return '';
}

function recordPaidStockSale(inv) {
  inv.items.filter((line) => line.stockId).forEach((line) => {
    const item = stockItemById(line.stockId);
    item.quantity -= line.qty;
    STOCK_SALES.push({ id: nextId('sale', STOCK_SALES), stockId: item.id, itemName: item.name, clientId: inv.clientId, invoiceId: inv.id,
      date: inv.paidOn || iso(TODAY), qty: line.qty, unitPrice: line.price });
  });
}

function createInvoice(d, send) {
  const inv = { id: nextInvoiceId(), clientId: d.client.id, petId: d.petId, date: iso(TODAY), due: iso(addDays(TODAY, d.terms)),
    paidOn: null, sentVia: d.client.contact, items: d.items, sent: send ? d.client.contact : null };
  INVOICES.push(inv);
  closeDialog();
  toast(send ? `${inv.id} sent to ${d.client.name} by ${CONTACT[d.client.contact].label}` : `${inv.id} created for ${d.client.name}`);
  renderRoute();
}

/* 6. ROUTER + SHELL ======================================================= */
const routes = [
  { re: /^\/dashboard$/, nav: 'dashboard', title: 'Dashboard', render: viewDashboard },
  { re: /^\/clients$/, nav: 'clients', title: 'Client Management', render: viewClients },
  { re: /^\/clients\/(c\d+)$/, nav: 'clients', title: 'Client', render: viewClient },
  { re: /^\/patients$/, nav: 'patients', title: 'Patient Directory', render: viewPatients },
  { re: /^\/patients\/(p\d+)$/, nav: 'patients', title: 'Patient record', render: viewPatient },
  { re: /^\/billing(?:\/new(?:\/(c\d+))?)?$/, nav: 'billing', title: 'Invoices & Billing', render: viewBilling },
  { re: /^\/appointments$/, nav: 'appointments-calendar', title: 'Appointments · Calendar', render: viewAppointments, after: () => { renderCalendar(); renderConfirmations(); renderCalendarReminders(); } },
  { re: /^\/appointments\/active$/, nav: 'appointments-active', title: 'Active Appointments', render: viewActiveAppointments },
  { re: /^\/appointments\/reminders$/, nav: 'appointments-reminders', title: 'Reminders', render: viewReminders },
  { re: /^\/staff$/, nav: 'staff', title: 'Staff & Schedule', render: viewStaffList },
  { re: /^\/staff\/(s\d+)$/, nav: 'staff', title: 'Staff profile', render: viewStaff },
  { re: /^\/stock$/, nav: 'stock', title: 'Stock', render: viewStock },
];
let currentPath = '';

function renderRoute({ focus = false } = {}) {
  const path = location.hash.slice(1) || '/dashboard';
  const view = $('#view');
  let route = null, match = null;
  for (const r of routes) { match = path.match(r.re); if (match) { route = r; break; } }
  const samePage = path === currentPath;
  currentPath = path;
  ui.editingClient = samePage ? ui.editingClient : false;
  if (!samePage && !/^\/staff\/s\d+$/.test(path)) ui.staffMonth = null;
  $$('.nav__link').forEach((a) => a.toggleAttribute('aria-current', !!route && a.dataset.nav === route.nav));
  $$('.nav__link').forEach((a) => { if (a.hasAttribute('aria-current')) a.setAttribute('aria-current', 'page'); });
  const inAppointments = !!route && route.nav.startsWith('appointments-');
  const apptGroup = $('#appointments-nav-group'); const apptToggle = $('[data-nav-toggle="appointments"]'); const apptSubnav = $('#appointments-subnav');
  apptGroup?.classList.toggle('is-current', inAppointments);
  if (inAppointments && apptSubnav?.hidden) { apptSubnav.hidden = false; apptToggle?.setAttribute('aria-expanded', 'true'); }
  if (!route) { document.title = 'Page not found · Vetpanion'; view.innerHTML = viewNotFound(); return; }
  document.title = `${route.title} · Vetpanion`;
  view.innerHTML = route.render(match[1]);
  route.after?.();
  if (!samePage) { window.scrollTo(0, 0); if (focus) $('#page-title')?.focus({ preventScroll: true }); }
  // "#/billing/new" and "#/billing/new/c1" open the invoice pop-up, then the address returns to plain "#/billing".
  if (/^\/billing\/new/.test(path)) {
    history.replaceState(null, '', '#/billing'); currentPath = '/billing';
    invoiceDialog({ clientId: match[1] });
  }
  if (isMobile()) setSidebar(false);
}

const isMobile = () => window.matchMedia('(max-width: 960px)').matches;
function setSidebar(show, remember = false) {
  const app = $('#app'); const btn = $('#sidebar-toggle');
  app.dataset.sidebar = show ? 'shown' : 'hidden';
  btn.setAttribute('aria-expanded', String(show));
  const label = show ? 'Hide workspace menu' : 'Show workspace menu';
  btn.setAttribute('aria-label', label); btn.title = label;
  $('#scrim').hidden = !(show && isMobile());
  if (remember && !isMobile()) pref.set('vp-sidebar', show ? 'shown' : 'hidden');
}
function setTheme(theme, remember = true) {
  document.documentElement.setAttribute('data-theme', theme);
  const sw = $('#theme-switch'); sw.setAttribute('aria-checked', String(theme === 'dark'));
  if (remember) pref.set('vp-theme', theme);
}

function setupShell() {
  $('#clinic-name').textContent = CLINIC_NAME;
  $('#topbar-date').textContent = fmtDate(TODAY, { weekday: 'long', month: 'short', day: 'numeric' });
  const me = staffById(SIGNED_IN_ID);
  $('#profile-btn').textContent = initials(me.name);
  $('#profile-btn').setAttribute('aria-label', `Signed in as ${me.name}`);
  $('#profile-menu').innerHTML = `<strong>${esc(me.name)}</strong><span class="muted small">${esc(me.role)}</span><p class="muted small" style="margin-top:8px">${esc(CLINIC_NAME)}</p>`;
  setTheme(document.documentElement.getAttribute('data-theme') || 'light', false);
  const saved = pref.get('vp-sidebar');
  setSidebar(isMobile() ? false : saved !== 'hidden');
}

/* 7. EVENTS + START-UP ==================================================== */
document.addEventListener('click', (e) => {
  const t = e.target;

  const navToggle = t.closest('[data-nav-toggle="appointments"]');
  if (navToggle) {
    const subnav = $('#appointments-subnav');
    const expanded = navToggle.getAttribute('aria-expanded') === 'true';
    navToggle.setAttribute('aria-expanded', String(!expanded));
    subnav.hidden = expanded;
    return;
  }

  // Saved invoices open their preview
  const invRow = t.closest('tr[data-invoice]');
  if (invRow && !t.closest('a, button')) { invoiceViewDialog(invRow.dataset.invoice); return; }

  // Saved tests and imaging studies open their preview
  const diagRow = t.closest('[data-diag]');
  if (diagRow && !t.closest('a, button')) { diagnosticViewDialog(diagRow.dataset.diag); return; }

  // Table rows that behave as links
  const row = t.closest('tr[data-href]');
  if (row && !t.closest('a, button')) { location.hash = row.dataset.href; return; }

  const dayLink = t.closest('[data-day]');
  if (dayLink && !t.closest('[data-action]')) {
    const d = parseISO(dayLink.dataset.day);
    if (dayLink.classList.contains('month__cell') || dayLink.tagName === 'A') {
      ui.cal.anchor = d; if (dayLink.classList.contains('month__cell')) ui.cal.view = 'day'; else ui.cal.view = 'day';
      if (location.hash === '#/appointments') { e.preventDefault(); renderCalendar(); return; }
    }
  }

  const activeCard = t.closest('[data-active-appointment]');
  if (activeCard && !t.closest('button, a')) {
    const ap = APPTS.find((x) => x.id === activeCard.dataset.activeAppointment);
    if (ap) { location.hash = `#/patients/${ap.petId}`; return; }
  }

  const apptEl = t.closest('[data-appt]');
  if (apptEl) { apptDialog(apptEl.dataset.appt); return; }

  const calBtn = t.closest('[data-cal]');
  if (calBtn) {
    const { view, anchor } = ui.cal; const dir = calBtn.dataset.cal;
    if (dir === 'today') ui.cal.anchor = new Date(TODAY);
    else { const n = dir === 'next' ? 1 : -1;
      ui.cal.anchor = view === 'day' ? addDays(anchor, n) : view === 'week' ? addDays(anchor, 7 * n) : new Date(anchor.getFullYear(), anchor.getMonth() + n, 1); }
    renderCalendar(); return;
  }
  const viewBtn = t.closest('[data-view]');
  if (viewBtn) { ui.cal.view = viewBtn.dataset.view; renderCalendar(); return; }

  const sm = t.closest('[data-staff-month]');
  if (sm) { ui.staffMonth = new Date(ui.staffMonth.getFullYear(), ui.staffMonth.getMonth() + Number(sm.dataset.staffMonth), 1); renderRoute(); return; }

  const stockCategory = t.closest('[data-stock-category]');
  if (stockCategory) {
    ui.stockCategory = stockCategory.dataset.stockCategory;
    $('#stock-categories').innerHTML = stockFiltersHtml();
    refreshStockRows();
    $('[data-stock-category="' + ui.stockCategory + '"]')?.focus({ preventScroll: true });
    return;
  }

  const act = t.closest('[data-action]');
  if (!act) return;
  const a = act.dataset.action;
  switch (a) {
    case 'toggle-client-form': {
      ui.clientFormOpen = !ui.clientFormOpen;
      const panel = $('#client-form-panel'); panel.hidden = !ui.clientFormOpen;
      $('[data-action=toggle-client-form][aria-expanded]')?.setAttribute('aria-expanded', String(ui.clientFormOpen));
      if (ui.clientFormOpen) $('#f-name', panel).focus();
      break;
    }
    case 'edit-client': ui.editingClient = true; renderRoute(); $('#f-name')?.focus(); break;
    case 'cancel-edit-client': ui.editingClient = false; renderRoute(); break;
    case 'register-patient': patientDialog(act.dataset.owner); break;
    case 'book-appointment': bookingDialog(act.dataset.pet); break;
    case 'add-reminder': reminderDialog({ clientId: act.dataset.client || '', petId: act.dataset.pet || '' }); break;
    case 'mark-reminder-sent': { const r = REMINDERS.find((item) => item.id === act.dataset.id); if (!r || r.sentOn) break; r.sentOn = iso(TODAY); toast(`${r.title} marked as sent`); renderRoute(); break; }
    case 'close-dialog': closeDialog(); break;
    case 'create-invoice': invoiceDialog({ clientId: act.dataset.client }); break;   // opens over the current page
    case 'add-stock-product': stockProductDialog(); break;
    case 'edit-stock-product': stockProductDialog(act.dataset.id); break;
    case 'record-stock-sale': stockSaleDialog(act.dataset.id); break;
    case 'show-low-stock':
      ui.stockLowOnly = true; ui.stockCategory = 'all'; renderRoute();
      document.getElementById('stock-low-only')?.focus({ preventScroll: true });
      break;
    case 'add-consult': consultDialog(act.dataset.pet); break;
    case 'add-vaccine': vaccineDialog(act.dataset.pet); break;
    case 'add-diagnostic': diagnosticDialog(act.dataset.pet); break;
    case 'add-med': { $('#meds').insertAdjacentHTML('beforeend', medRowHtml()); $$('[data-med]').at(-1).querySelector('input').focus(); break; }
    case 'remove-med': { const rows = $$('[data-med]'); if (rows.length > 1) act.closest('[data-med]').remove(); else $$('input', rows[0]).forEach((i) => { i.value = ''; }); break; }
    case 'preview-invoice': {
      const form = $('[data-form=invoice]'); const d = readInvoiceForm(form);
      if (showErrors(form, d.errors)) break;
      invoiceDraft = d; invoicePreviewDialog(d); break;
    }
    case 'back-to-invoice': invoiceDialog({ clientId: invoiceDraft.client.id, petId: invoiceDraft.petId, terms: invoiceDraft.terms, items: invoiceDraft.items }); break;
    case 'send-invoice': createInvoice(invoiceDraft, true); break;
    case 'send-saved-invoice': {
      const inv = INVOICES.find((i) => i.id === act.dataset.id); const c = clientById(inv.clientId);
      inv.sent = c.contact; closeDialog(); toast(`${inv.id} sent to ${c.name} by ${CONTACT[c.contact].label}`); renderRoute(); break;
    }
    case 'add-line': { $('#lines').insertAdjacentHTML('beforeend', lineRowHtml()); $$('[data-line]').at(-1).querySelector('input').focus(); break; }
    case 'remove-line': { const rows = $$('[data-line]'); if (rows.length > 1) act.closest('[data-line]').remove(); else { $$('input, select', rows[0]).forEach((i) => { i.value = ''; }); rows[0].dataset.stockId = ''; $('[name=desc]', rows[0]).readOnly = false; $('[name=qty]', rows[0]).removeAttribute('max'); } recalcInvoice(); break; }
    case 'record-payment': {
      const inv = INVOICES.find((i) => i.id === act.dataset.id);
      const stockError = stockPaymentError(inv);
      if (stockError) { toast(stockError); break; }
      inv.paidOn = iso(TODAY); recordPaidStockSale(inv);
      toast(`${inv.id} marked as paid · ${money(invoiceTotal(inv))}`); closeDialog(); renderRoute(); break;
    }
    case 'confirm-appt': { const ap = APPTS.find((x) => x.id === act.dataset.id); ap.status = 'confirmed'; toast(`${petById(ap.petId).name}'s appointment confirmed`); renderCalendar(false); renderConfirmations(); break; }
    case 'appt-status': {
      const ap = APPTS.find((x) => x.id === act.dataset.id); ap.status = act.dataset.status;
      const word = { confirmed: 'confirmed', 'checked-in': 'checked in', completed: 'completed', cancelled: 'cancelled' }[ap.status];
      toast(`${petById(ap.petId).name}'s appointment ${word}`); closeDialog(); renderRoute(); break;
    }
    case 'start-visit': {
      const ap = APPTS.find((x) => x.id === act.dataset.id);
      if (!ap || ap.date !== iso(TODAY) || ['completed', 'cancelled'].includes(ap.status)) break;
      ap.status = 'in-progress'; closeDialog(); toast(`${petById(ap.petId).name}'s visit started`);
      location.hash = `#/patients/${ap.petId}`; break;
    }
    case 'open-active-patient': {
      const ap = APPTS.find((x) => x.id === act.dataset.id);
      if (ap) location.hash = `#/patients/${ap.petId}`;
      break;
    }
    case 'end-visit': {
      const ap = APPTS.find((x) => x.id === act.dataset.id);
      if (!ap || ap.status !== 'in-progress') break;
      ap.status = 'completed'; closeDialog(); toast(`${petById(ap.petId).name}'s visit completed`);
      location.hash = '#/appointments/active'; break;
    }
    default: break;
  }
});

document.addEventListener('keydown', (e) => {
  const activeCard = e.target.closest?.('[data-active-appointment]');
  if (activeCard && !e.target.closest?.('button, a') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); const ap = APPTS.find((x) => x.id === activeCard.dataset.activeAppointment); if (ap) location.hash = `#/patients/${ap.petId}`; return; }
  const diagRow = e.target.closest?.('[data-diag]');
  if (diagRow && (e.key === 'Enter' || e.key === ' ') && e.target === diagRow) { e.preventDefault(); diagnosticViewDialog(diagRow.dataset.diag); }
  const invRow = e.target.closest?.('tr[data-invoice]');
  if (invRow && (e.key === 'Enter' || e.key === ' ') && e.target === invRow) { e.preventDefault(); invoiceViewDialog(invRow.dataset.invoice); }
  const row = e.target.closest?.('tr[data-href]');
  if (row && (e.key === 'Enter' || e.key === ' ') && e.target === row) { e.preventDefault(); location.hash = row.dataset.href; }
  if (e.key === 'Escape') { $('#profile-menu').hidden = true; $('#profile-btn').setAttribute('aria-expanded', 'false'); }
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'client-search') { ui.clientQuery = e.target.value; $('#client-results').innerHTML = clientCardsHtml(ui.clientQuery); }
  else if (e.target.id === 'stock-search') { ui.stockQuery = e.target.value; refreshStockRows(); }
  else if (e.target.id === 'stock-sale-qty') syncStockSaleDialog();
  else if (e.target.id === 'patient-search') { ui.patientQuery = e.target.value; $('#patient-rows').innerHTML = patientRowsHtml(); }
  else if (e.target.id === 'v-next') e.target.dataset.touched = '1';
  else if (e.target.closest?.('[data-line]')) recalcInvoice();
});
document.addEventListener('change', (e) => {
  if (e.target.name === 'stock' && e.target.closest?.('[data-line]')) syncInvoiceStockRow(e.target.closest('[data-line]'));
  else if (e.target.id === 'stock-sale-product') syncStockSaleDialog();
  else if (e.target.id === 'reminder-client') syncReminderPatient();
  else if (e.target.id === 'stock-low-only') { ui.stockLowOnly = e.target.checked; refreshStockRows(); }
  else if (e.target.id === 'patient-species') { ui.patientSpecies = e.target.value; $('#patient-rows').innerHTML = patientRowsHtml(); }
  else if (e.target.id === 'inv-client') syncInvoiceClient();
  else if (e.target.name === 'category' && e.target.closest?.('[data-form=diagnostic]')) $('#d-type').innerHTML = diagTypeOptions(e.target.value);
  else if (e.target.id === 'v-given' && e.target.value) { const n = $('#v-next'); if (!n.dataset.touched) n.value = iso(addDays(parseISO(e.target.value), 365)); }
});

document.addEventListener('submit', (e) => {
  const form = e.target.closest('form[data-form]'); if (!form) return;
  e.preventDefault();
  const kind = form.dataset.form; const f = form.elements;

  if (kind === 'add-client' || kind === 'edit-client') {
    if (showErrors(form, validateClient(form))) return;
    const data = { name: f.name.value.trim(), phone: f.phone.value.trim(), email: f.email.value.trim(), contact: f.contact.value };
    if (kind === 'add-client') {
      const c = { id: nextId('c', CLIENTS), since: 0, ...data }; CLIENTS.push(c);
      ui.clientFormOpen = false; ui.clientQuery = '';
      toast(`${c.name} added as a client`); renderRoute();
    } else {
      Object.assign(clientById(form.dataset.id), data); ui.editingClient = false;
      toast('Contact details saved'); renderRoute();
    }
  }

  if (kind === 'register') {
    const errors = [];
    if (!f.owner.value) errors.push({ field: f.owner, msg: 'Choose the owner.' });
    if (!f.name.value.trim()) errors.push({ field: f.name, msg: 'Enter the pet\'s name.' });
    if (!f.breed.value.trim()) errors.push({ field: f.breed, msg: 'Enter the breed.' });
    if (!f.born.value) errors.push({ field: f.born, msg: 'Enter the date of birth. An estimate is fine.' });
    if (!(Number(f.weight.value) > 0)) errors.push({ field: f.weight, msg: 'Enter the weight in kilograms.' });
    if (showErrors(form, errors)) return;
    const split = (s) => s.split(';').map((x) => x.trim()).filter(Boolean);
    const pet = { id: nextId('p', PETS), name: f.name.value.trim(), species: f.species.value, breed: f.breed.value.trim(), sex: f.sex.value,
      born: f.born.value, age: 0, weight: Number(f.weight.value), blood: f.blood.value.trim() || null, allergies: split(f.allergies.value), chronic: split(f.chronic.value),
      owner: f.owner.value, visits: [], vaccines: [], diagnostics: [] };
    PETS.push(pet); closeDialog(); toast(`${pet.name} registered`);
    location.hash = `#/patients/${pet.id}`; if (currentPath === `/patients/${pet.id}`) renderRoute();
  }

  if (kind === 'book') {
    const errors = [];
    if (!f.pet.value) errors.push({ field: f.pet, msg: 'Choose the patient.' });
    if (!f.date.value) errors.push({ field: f.date, msg: 'Pick a date.' });
    if (!f.time.value) errors.push({ field: f.time, msg: 'Pick a start time.' });
    if (showErrors(form, errors)) return;
    addAppt(f.date.value, f.time.value, Number(f.dur.value), f.pet.value, f.type.value, f.vet.value, f.confirmed.checked ? 'confirmed' : 'unconfirmed', f.notes.value.trim());
    ui.cal.anchor = parseISO(f.date.value);
    closeDialog(); toast(`${petById(f.pet.value).name} booked for ${relDay(f.date.value)}, ${fmtTime(f.time.value)}`);
    renderRoute();
    if ($('#cal')) renderCalendar();
  }

  if (kind === 'diagnostic') {
    const errors = [];
    const file = f.file.files[0];
    if (!f.name.value.trim()) errors.push({ field: f.name, msg: 'Enter the name of the test or technique.' });
    if (!f.date.value) errors.push({ field: f.date, msg: 'Pick the date it was done.' });
    if (!f.findings.value.trim()) errors.push({ field: f.findings, msg: 'Describe the findings.' });
    if (!f.diagnosis.value.trim()) errors.push({ field: f.diagnosis, msg: 'Enter the diagnosis, or write Pending.' });
    if (file && !(file.type === 'application/pdf' || /\.pdf$/i.test(file.name))) errors.push({ field: f.file, msg: 'The report must be a PDF file.' });
    else if (file && file.size > 10 * 1024 * 1024) errors.push({ field: f.file, msg: 'The PDF is larger than 10 MB. Choose a smaller file.' });
    if (showErrors(form, errors)) return;
    const pet = petById(form.dataset.pet);
    (pet.diagnostics ||= []).push({
      id: `${pet.id}-d${pet.diagnostics.length + 1}`, category: f.category.value, type: f.type.value, name: f.name.value.trim(), date: f.date.value,
      findings: f.findings.value.trim(), diagnosis: f.diagnosis.value.trim(),
      file: file ? { name: file.name, size: file.size, url: URL.createObjectURL(file) } : null,
    });
    closeDialog(); toast(`${f.name.value.trim()} added to ${pet.name}'s record`); renderRoute();
  }

  if (kind === 'vaccine') {
    const errors = [];
    if (!f.name.value.trim()) errors.push({ field: f.name, msg: 'Enter the vaccine name.' });
    if (!f.given.value) errors.push({ field: f.given, msg: 'Pick the date the vaccine was given.' });
    if (!f.due.value) errors.push({ field: f.due, msg: 'Pick the date the next dose is due.' });
    else if (f.given.value && f.due.value <= f.given.value) errors.push({ field: f.due, msg: 'The next due date must be after the date given.' });
    if (showErrors(form, errors)) return;
    const pet = petById(form.dataset.pet);
    pet.vaccines.push({ name: f.name.value.trim(), given: f.given.value, due: f.due.value });
    closeDialog(); toast(`${f.name.value.trim()} added to ${pet.name}'s vaccinations`); renderRoute();
  }

  if (kind === 'consult') {
    const errors = [];
    if (!f.date.value) errors.push({ field: f.date, msg: 'Pick the date of the visit.' });
    if (!f.reason.value.trim()) errors.push({ field: f.reason, msg: 'Enter the reason for the visit.' });
    if (!f.outcome.value.trim()) errors.push({ field: f.outcome, msg: 'Describe the outcome of the visit.' });
    const meds = [];
    $$('[data-med]', form).forEach((row) => {
      const name = $('[name=med]', row).value.trim(); const dose = $('[name=dose]', row).value.trim(); const days = $('[name=days]', row).value;
      if (!name && !dose && days === '') return;                                  // ignore untouched rows
      if (!name) errors.push({ field: $('[name=med]', row), msg: 'Enter the medication name.' });
      if (!dose) errors.push({ field: $('[name=dose]', row), msg: `Enter the dose for ${name || 'the medication'}.` });
      if (days !== '' && !(Number(days) >= 1)) errors.push({ field: $('[name=days]', row), msg: `Days for ${name || 'the medication'} must be 1 or more, or left empty.` });
      meds.push({ name, dose, days: days === '' ? 1 : Math.round(Number(days)), refill: null });
    });
    if (showErrors(form, errors)) return;
    const pet = petById(form.dataset.pet);
    pet.visits.push({ date: f.date.value, reason: f.reason.value.trim(), outcome: f.outcome.value.trim(), vetId: f.vet.value, meds });
    closeDialog(); toast(`Consult added to ${pet.name}'s history`); renderRoute();
  }

  if (kind === 'add-stock' || kind === 'edit-stock') {
    const errors = [];
    const name = f.name.value.trim(), category = f.category.value;
    const cost = Number(f.cost.value), price = Number(f.price.value);
    const quantity = Number(f.quantity.value), reorderAt = Number(f.reorderAt.value);
    if (!name) errors.push({ field: f.name, msg: 'Enter the product name.' });
    if (!STOCK_CATEGORIES.some((item) => item.id === category)) errors.push({ field: f.category, msg: 'Choose a product category.' });
    if (f.cost.value === '' || !Number.isFinite(cost) || cost < 0) errors.push({ field: f.cost, msg: 'Enter a valid wholesale cost.' });
    if (f.price.value === '' || !Number.isFinite(price) || price < 0) errors.push({ field: f.price, msg: 'Enter a valid clinic sale price.' });
    if (f.quantity.value === '' || !Number.isInteger(quantity) || quantity < 0) errors.push({ field: f.quantity, msg: 'Enter a whole number of units in stock.' });
    if (f.reorderAt.value === '' || !Number.isInteger(reorderAt) || reorderAt < 0) errors.push({ field: f.reorderAt, msg: 'Enter a whole-number reorder level.' });
    if (showErrors(form, errors)) return;
    const values = { name, category, cost, price, quantity, reorderAt };
    if (kind === 'add-stock') {
      const item = { id: nextId('st', STOCK_ITEMS), ...values };
      STOCK_ITEMS.push(item); toast(item.name + ' added to stock');
    } else {
      Object.assign(stockItemById(form.dataset.id), values); toast('Product details saved');
    }
    closeDialog(); renderRoute();
  }

  if (kind === 'stock-sale') {
    const errors = [], item = stockItemById(f.product.value), client = clientById(f.client.value);
    const quantity = Number(f.quantity.value);
    if (!item) errors.push({ field: f.product, msg: 'Choose a product.' });
    if (!client) errors.push({ field: f.client, msg: 'Choose the client for this sale.' });
    if (!Number.isInteger(quantity) || quantity < 1) errors.push({ field: f.quantity, msg: 'Enter a whole number of units.' });
    else if (item && quantity > item.quantity) errors.push({ field: f.quantity, msg: 'Only ' + item.quantity + ' units are currently available.' });
    if (showErrors(form, errors)) return;
    const paid = f.payment.value === 'paid', invoiceId = nextInvoiceId(), saleId = nextId('sale', STOCK_SALES);
    const invoice = { id: invoiceId, clientId: client.id, petId: null, date: iso(TODAY),
      due: paid ? iso(TODAY) : iso(addDays(TODAY, 14)), paidOn: paid ? iso(TODAY) : null,
      sentVia: client.contact, sent: null, items: [{ desc: item.name, price: item.price, qty: quantity, stockId: item.id }] };
    INVOICES.push(invoice);
    if (paid) recordPaidStockSale(invoice);
    closeDialog(); toast(item.name + (paid ? ' sold' : ' added to invoice') + ' · ' + invoiceId + (paid ? ' paid' : ' awaiting payment'));
    renderRoute();
  }

  if (kind === 'reminder') {
    const clientId = form.dataset.clientLocked === 'true' ? $('#reminder-client').value : f.client.value;
    const petId = form.dataset.petLocked === 'true' ? $('#reminder-pet').value : f.pet.value;
    const client = clientById(clientId), pet = petById(petId), errors = [];
    const title = f.title.value.trim(), eventDate = f.eventDate.value, timing = f.timing.value;
    if (!client) errors.push({ field: $('#reminder-client'), msg: 'Choose a client.' });
    if (!pet || (client && pet.owner !== client.id)) errors.push({ field: $('#reminder-pet'), msg: 'Choose a patient belonging to this client.' });
    if (!title) errors.push({ field: f.title, msg: 'Enter the reminder name or reason.' });
    if (!eventDate || eventDate < iso(TODAY)) errors.push({ field: f.eventDate, msg: 'Choose today or a future date.' });
    if (showErrors(form, errors)) return;
    const reminder = { id: nextId('r', REMINDERS), clientId: client.id, petId: pet.id, title, eventDate, timing,
      sendDate: reminderSendDate(eventDate, timing), note: f.note.value.trim(), sentOn: null, createdOn: iso(TODAY) };
    REMINDERS.push(reminder); closeDialog(); toast(`Reminder saved for ${client.name}`); renderRoute();
  }

  if (kind === 'invoice') {
    const d = readInvoiceForm(form);
    if (showErrors(form, d.errors)) return;
    createInvoice(d, false);
  }
});

// Top bar controls
$('#sidebar-toggle').addEventListener('click', () => setSidebar($('#app').dataset.sidebar !== 'shown', true));
$('#scrim').addEventListener('click', () => setSidebar(false));
$('#theme-switch').addEventListener('click', () => setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'));
$('#refresh').addEventListener('click', (e) => {
  const btn = e.currentTarget; btn.classList.remove('is-spinning'); void btn.offsetWidth; btn.classList.add('is-spinning');
  $('#view').innerHTML = viewLoading();
  setTimeout(() => { renderRoute(); toast('Clinic data refreshed'); }, 450);
});
$('#profile-btn').addEventListener('click', (e) => {
  const menu = $('#profile-menu'); menu.hidden = !menu.hidden; e.currentTarget.setAttribute('aria-expanded', String(!menu.hidden));
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('.profile')) { $('#profile-menu').hidden = true; $('#profile-btn').setAttribute('aria-expanded', 'false'); }
});

window.addEventListener('hashchange', () => renderRoute({ focus: true }));
window.addEventListener('resize', () => { if (ui.cal.view === 'month' && $('#cal')) renderCalendar(false); });

setupShell();
$('#view').innerHTML = viewLoading();
setTimeout(() => renderRoute(), 250);

})();
