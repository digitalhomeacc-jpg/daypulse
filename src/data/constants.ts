import type { Category, FoodPreset } from '../types';

export const STORAGE_KEY = 'daypulse_sanket_os_v4';
export const PG27_STORAGE_KEY = 'pg27.v1';
export const PG27_BRIDGE_KEY = 'daypulse_pg_bridge';
export const SUPABASE_CFG_KEY = 'daypulse_supabase_cfg';
export const SUPABASE_AUTH_KEY = 'daypulse.sb.auth';
export const SUPABASE_LAST_EMAIL_KEY = 'daypulse.sb.lastEmail';
export const SUPABASE_HEALTH_AT_KEY = 'daypulse.sb.healthAt';

export const EVOLUTION_TIERS = [
  { level: 1, name: 'Reset', minXp: 0 },
  { level: 2, name: 'Steady Footing', minXp: 250 },
  { level: 3, name: 'Sharp Edge', minXp: 700 },
  { level: 4, name: 'High Agency', minXp: 1500 },
  { level: 5, name: 'Unshakeable', minXp: 2800 },
  { level: 6, name: 'Heavyweight', minXp: 4500 },
  { level: 7, name: 'Fully Built', minXp: 7000 },
] as const;

export interface ChecklistItemDef {
  id: string;
  label: string;
  tag: string;
  xp: number;
}

export interface MicroStepDef {
  id: string;
  label: string;
}

// Priority #1: The Floor
export const FLOOR_ITEMS: ChecklistItemDef[] = [
  { id: 'out_of_bed', label: 'Got out of bed (feet on floor)', tag: 'Start', xp: 20 },
  { id: 'brush_teeth', label: 'Brushed teeth', tag: 'Hygiene', xp: 15 },
  { id: 'shower_bath', label: 'Shower / bath + fresh clothes', tag: 'Hygiene', xp: 25 },
  { id: 'room_tidy', label: '5-Min Room & Desk Reset', tag: 'Space', xp: 25 },
  { id: 'am_skincare', label: 'AM Skincare (4-step protect)', tag: 'Skin', xp: 20 },
  { id: 'pm_skincare', label: 'PM Skincare (2-step repair)', tag: 'Skin', xp: 15 },
  { id: 'eat_real_meal', label: 'Drank water & ate at least 1 real meal', tag: 'Fuel', xp: 20 },
];

export const MICRO_ROOM_ZONES: MicroStepDef[] = [
  { id: 'zone_bed', label: 'Bed flat' },
  { id: 'zone_desk', label: 'Desk cleared' },
  { id: 'zone_trash', label: 'Trash binned' },
  { id: 'zone_laundry', label: 'Laundry & shoes lined up' },
];

export const MICRO_AM_SKIN: MicroStepDef[] = [
  { id: 'am_cleanser', label: 'Cetaphil Gentle Cleanser' },
  { id: 'am_vitc', label: 'Plum Vitamin C Serum' },
  { id: 'am_dam', label: 'Cetaphil DAM Moisturizer' },
  { id: 'am_spf', label: 'UV Doux Silicone SPF 50+' },
];

export const MICRO_PM_SKIN: MicroStepDef[] = [
  { id: 'pm_cleanser', label: 'Cetaphil Cleanser' },
  { id: 'pm_moist', label: 'Night Moisturizer' },
];

export const RESCUE_STEPS = [
  {
    title: 'Feet on the floor. Lights on. Don’t negotiate.',
    sub: 'Throw the blanket off and stand up. The first 30 seconds are the hardest part.',
  },
  {
    title: 'Walk to the sink. Brush teeth & splash cold water.',
    sub: 'Leave the phone on the desk. Wake your nervous system up first.',
  },
  {
    title: 'Clear the desk & bin stray trash/wrappers.',
    sub: '60 seconds of clearing clutter removes 80% of mental fog.',
  },
  {
    title: 'Flatten the bed & line up shoes/laundry.',
    sub: 'Make the room look like someone who respects himself lives here.',
  },
  {
    title: 'Step straight into the shower → AM skincare.',
    sub: 'Five minutes from now you will feel like a different person.',
  },
] as const;

export const SOS_MICRO_ACTIONS = [
  'Walk to the sink and splash ice-cold water on your face and wrists for 20 seconds.',
  'Drop right now and do 20 slow, controlled pushups until your heart rate shifts.',
  'Put your phone face-down across the room and pick up the acoustic guitar for 3 minutes.',
  'Grab a trash bag and clear 5 stray items off your desk and floor right now.',
  'Step out into the corridor or terrace for 3 minutes of fresh air with zero phone.',
  'Drink one full glass of cold water and write 1 honest sentence in your Headspace check-in.',
];

export const PERSONALITY_ITEMS: ChecklistItemDef[] = [
  { id: 'social_courage', label: 'Initiated a real conversation / led room energy', tag: 'Social', xp: 25 },
  { id: 'calm_composure', label: 'Zero needy texting, zero spiraling, calm voice', tag: 'Composure', xp: 25 },
  { id: 'guitar_edge', label: '15m+ Acoustic Guitar (chords / full song rep)', tag: 'Skill', xp: 20 },
  { id: 'sharp_mind', label: '15m Non-medical reading, essay, or cinema with intent', tag: 'Depth', xp: 20 },
  { id: 'present_offline', label: '30m+ outside the room with phone away', tag: 'Presence', xp: 15 },
];

export const CORE_HABITS: ChecklistItemDef[] = [
  { id: 'anki_done', label: 'Anki FSRS / CoreBTR / Marrow block done', tag: 'NEET PG', xp: 35 },
  { id: 'gym_lift', label: 'Barbell / Strength session completed', tag: 'Body', xp: 40 },
  { id: 'builder_rep', label: 'Handled real work (admin / app / building)', tag: 'Agency', xp: 25 },
  { id: 'phone_away', label: 'Zero late-night doomscroll / phone off bed', tag: 'Control', xp: 25 },
  { id: 'zero_autopilot', label: 'Stayed under watchlist caps today', tag: 'Control', xp: 35 },
];

export const DAILY_EDGE_REPS = [
  'Leave the hostel room for a 15-minute walk or chai solo with no phone — just breathe and be out in the world.',
  'Talk to one person on campus or OPD you normally walk past — hold easy eye contact and ask one genuine question.',
  'Play one acoustic song cleanly from start to finish without checking your screen.',
  'Clean one neglected corner of your room (wardrobe shelf, cables, or shoes) so your space feels sharp.',
  'During gang time or poker tonight, stay relaxed, listen well, and head back to sleep on your own terms.',
  'When a heavy thought hits tonight, write two honest lines here and do 20 pushups before deciding anything.',
];

export const FOOD_PRESETS: FoodPreset[] = [
  { id: 'power_shake', name: 'Signature Power Shake', desc: 'Amul milk · Pintola PB · MB Oats · Banana · Dry fruits', kcal: 720, p: 38, c: 84, f: 24, slot: 'Post-Workout' },
  { id: 'amul_protein', name: 'Amul Protein Shake / Lassi', desc: 'Fast hostel protein hit', kcal: 160, p: 20, c: 12, f: 3, slot: 'Snack' },
  { id: 'tandoori', name: 'Tandoori Chicken (Half)', desc: 'High-protein lean dinner', kcal: 480, p: 52, c: 8, f: 24, slot: 'Dinner' },
  { id: 'eggs_toast', name: '4 Boiled Eggs + 2 Toast', desc: 'Clean morning fuel', kcal: 420, p: 28, c: 32, f: 20, slot: 'Breakfast' },
  { id: 'mess_meal', name: 'Hostel Mess Meal', desc: 'Dal, 3 Roti, Sabzi, Rice', kcal: 540, p: 16, c: 86, f: 14, slot: 'Lunch' },
  { id: 'paneer_plate', name: 'Paneer Bhurji (150g)', desc: 'High-protein veg option', kcal: 430, p: 26, c: 14, f: 30, slot: 'Dinner' },
];

export const MOOD_OPTIONS = [
  { val: 5, label: 'Locked In', short: '5 · Locked' },
  { val: 4, label: 'Steady', short: '4 · Steady' },
  { val: 3, label: 'Restless', short: '3 · Restless' },
  { val: 2, label: 'Heavy', short: '2 · Heavy' },
  { val: 1, label: 'Drained', short: '1 · Drained' },
] as const;

export const MOOD_COACH: Record<number, { title: string; text: string }> = {
  5: {
    title: 'LOCKED IN · PRESS THE ADVANTAGE',
    text: 'Switch to Full-Build Day and hit the heavy stuff: lifting, study, or getting out in the world.',
  },
  4: {
    title: 'STEADY · QUIET COMPOUNDING',
    text: 'Keep The Floor locked in, tidy your space, eat right, and stack one solid personality rep.',
  },
  3: {
    title: 'RESTLESS · BREAK THE STUCK LOOP',
    text: 'Put the phone down for 5 minutes. Splash cold water, tidy your desk, or pick up the guitar.',
  },
  2: {
    title: 'HEAVY · STAY ON LOW-BATTERY MODE',
    text: 'Don’t demand perfection today. Win The Floor (brush, shower, 5-min tidy, eat once) — that counts as a 100% day.',
  },
  1: {
    title: 'DRAINED · JUST HIT THE 5-MIN RESET',
    text: 'You don’t need to fix everything tonight. Tap "5-Min Get-Up Reset", get your feet on the floor, and go one minute at a time.',
  },
};

export const DEFAULT_MANIFESTO =
  'First win the basics: out of bed, clean body, tidy room, simple skincare, real food. Then build the sharp, grounded version of myself one honest day at a time.';

export const TRIGGERS = ['Focused', 'Stress', 'Boredom', 'Post-Duty', 'Late Night', 'Social', 'Lonely / Heavy'] as const;

export const TOMORROW_LOCK_PRESETS = [
  'Feet on floor → Cold water → 5-Min Get-Up Reset before touching phone',
  '15m Anki FSRS + 4 boiled eggs immediately after shower',
  'Straight to gym / barbell at 5:30 PM with zero delay',
] as const;

export function getDefaultCategories(): Category[] {
  return [
    { id: 'duty', name: 'Real Duty Hours', stealthName: 'Clinical Duty', group: 'productive', color: '#38bdf8', icon: 'stethoscope', mode: 'time', isPrivate: false, dailyCap: null, capUnit: 'mins', defaultMins: 60, targetMins: 420 },
    { id: 'study', name: 'Studying · NEET PG', stealthName: 'Study Focus', group: 'productive', color: '#60a5fa', icon: 'book-open', mode: 'time', isPrivate: false, dailyCap: null, capUnit: 'mins', defaultMins: 45, targetMins: 240 },
    { id: 'gym', name: 'Gym / Barbell', stealthName: 'Strength Training', group: 'productive', color: '#10b981', icon: 'dumbbell', mode: 'time', isPrivate: false, dailyCap: null, capUnit: 'mins', defaultMins: 60, targetMins: 60 },
    { id: 'craft', name: 'Guitar / Building', stealthName: 'Skill & Craft', group: 'productive', color: '#2dd4bf', icon: 'music', mode: 'time', isPrivate: false, dailyCap: null, capUnit: 'mins', defaultMins: 30, targetMins: 30 },
    { id: 'gang', name: 'With the Gang', stealthName: 'Social Hangout', group: 'social', color: '#f59e0b', icon: 'users', mode: 'time', isPrivate: false, dailyCap: null, capUnit: 'mins', defaultMins: 45, targetMins: 75 },
    { id: 'poker', name: 'Playing Poker', stealthName: 'Game Session', group: 'social', color: '#fbbf24', icon: 'dices', mode: 'time', isPrivate: false, dailyCap: null, capUnit: 'mins', defaultMins: 60, targetMins: 30 },
    { id: 'sleep', name: 'Sleep & Nap', stealthName: 'Sleep & Nap', group: 'essential', color: '#71717a', icon: 'moon', mode: 'time', isPrivate: false, dailyCap: null, capUnit: 'mins', defaultMins: 420, targetMins: 420 },
    { id: 'routine', name: 'Hygiene / Room / Meals', stealthName: 'Daily Routine', group: 'essential', color: '#14b8a6', icon: 'coffee', mode: 'time', isPrivate: false, dailyCap: null, capUnit: 'mins', defaultMins: 30, targetMins: 105 },
    { id: 'cigs', name: 'Cigarettes', stealthName: 'Air Break · C', group: 'reduce', color: '#f43f5e', icon: 'wind', mode: 'both', isPrivate: true, dailyCap: 3, capUnit: 'count', defaultMins: 10, targetMins: 15 },
    { id: 'joints', name: "Smoking J's", stealthName: 'Evening Break · J', group: 'reduce', color: '#fb923c', icon: 'flame', mode: 'both', isPrivate: true, dailyCap: 1, capUnit: 'count', defaultMins: 25, targetMins: 20 },
    { id: 'procrast', name: 'Procrastination', stealthName: 'Idle / Drift', group: 'reduce', color: '#eab308', icon: 'hourglass', mode: 'time', isPrivate: false, dailyCap: 45, capUnit: 'mins', defaultMins: 30, targetMins: 30 },
    { id: 'private_reset', name: 'Solo Habit', stealthName: 'Rest · Z', group: 'reduce', color: '#fb7185', icon: 'shield', mode: 'both', isPrivate: true, dailyCap: 0, capUnit: 'count', defaultMins: 15, targetMins: 0 },
  ];
}

export const DAY_SCAFFOLDS = {
  duty: {
    label: 'Internship Duty Day',
    blocks: [
      { cat: 'sleep', s: 30, e: 420, trig: '', note: 'Night sleep' },
      { cat: 'routine', s: 420, e: 475, trig: '', note: 'Out of bed, brush, shower, 5m room reset, AM skincare' },
      { cat: 'duty', s: 510, e: 840, trig: 'Focused', note: 'Hospital internship shift' },
      { cat: 'routine', s: 840, e: 890, trig: '', note: 'Lunch & power shake' },
      { cat: 'study', s: 900, e: 1050, trig: 'Focused', note: 'CoreBTR / Anki FSRS' },
      { cat: 'gym', s: 1065, e: 1125, trig: 'Focused', note: 'Barbell training' },
      { cat: 'gang', s: 1150, e: 1215, trig: 'Social', note: 'Chai & unwind with gang' },
      { cat: 'routine', s: 1290, e: 1320, trig: '', note: 'Dinner & PM skincare' },
    ],
  },
  crash: {
    label: 'Post-Duty Recovery',
    blocks: [
      { cat: 'sleep', s: 60, e: 540, trig: '', note: 'Post-duty recovery sleep' },
      { cat: 'routine', s: 540, e: 590, trig: '', note: '5-min room reset, shower, AM skincare, real meal' },
      { cat: 'study', s: 660, e: 750, trig: 'Post-Duty', note: 'Light Anki review only' },
      { cat: 'gang', s: 1020, e: 1110, trig: 'Social', note: 'Easy evening chai' },
      { cat: 'craft', s: 1140, e: 1180, trig: 'Focused', note: 'Acoustic guitar decompress' },
      { cat: 'routine', s: 1260, e: 1290, trig: '', note: 'Dinner & PM skincare' },
    ],
  },
  study: {
    label: 'Full Study Day',
    blocks: [
      { cat: 'sleep', s: 30, e: 450, trig: '', note: 'Full 7h sleep' },
      { cat: 'routine', s: 450, e: 500, trig: '', note: 'Brush, shower, room tidy, AM skincare' },
      { cat: 'study', s: 510, e: 720, trig: 'Focused', note: 'Morning NEET PG deep block' },
      { cat: 'routine', s: 720, e: 780, trig: '', note: 'Lunch & walk' },
      { cat: 'study', s: 810, e: 1020, trig: 'Focused', note: 'Marrow QBank + Anki' },
      { cat: 'gym', s: 1050, e: 1115, trig: 'Focused', note: 'Strength session' },
      { cat: 'gang', s: 1140, e: 1210, trig: 'Social', note: 'Evening break with friends' },
      { cat: 'routine', s: 1260, e: 1300, trig: '', note: 'Dinner & PM skincare' },
    ],
  },
} as const;
