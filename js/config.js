/* DayPulse — Module 1: Configuration, Checklists, Presets & Default Categories */
'use strict';

const STORAGE_KEY = 'daypulse_sanket_os_v4';

const EVOLUTION_TIERS = [
  { level: 1, name: 'Reset', minXp: 0 },
  { level: 2, name: 'Steady Footing', minXp: 250 },
  { level: 3, name: 'Sharp Edge', minXp: 700 },
  { level: 4, name: 'High Agency', minXp: 1500 },
  { level: 5, name: 'Unshakeable', minXp: 2800 },
  { level: 6, name: 'Heavyweight', minXp: 4500 },
  { level: 7, name: 'Fully Built', minXp: 7000 }
];

// Priority #1: The Floor — Getting out of bed, hygiene, room tidy, real skincare (zero perfumes)
const FLOOR_ITEMS = [
  { id: 'out_of_bed', label: 'Got out of bed (feet on floor, no rotting)', tag: 'Start', xp: 20 },
  { id: 'brush_teeth', label: 'Brushed teeth', tag: 'Hygiene', xp: 15 },
  { id: 'shower_bath', label: 'Took a bath / shower + fresh clothes', tag: 'Hygiene', xp: 25 },
  { id: 'room_tidy', label: '5-Min Room & Desk Reset (bed, desk, trash)', tag: 'Space', xp: 25 },
  { id: 'am_skincare', label: 'AM Skincare (Cetaphil + Vit C + DAM + UV Doux SPF)', tag: 'Skin', xp: 20 },
  { id: 'pm_skincare', label: 'PM Skincare (Cleanse + Night Moisturizer)', tag: 'Skin', xp: 15 },
  { id: 'eat_real_meal', label: 'Drank water & ate at least 1 real meal', tag: 'Fuel', xp: 20 }
];

const RESCUE_STEPS = [
  { title: 'Feet on the floor. Lights on. Don’t negotiate.', sub: 'Throw the blanket off and stand up. The first 30 seconds are the hardest part.' },
  { title: 'Walk to the sink. Brush teeth & cold water on face.', sub: 'Do not check your phone yet. Just wake your nervous system up.' },
  { title: 'Clear the hostel desk & toss any trash/wrappers.', sub: 'A chaotic desk keeps your brain foggy. 60 seconds clears 80% of visual clutter.' },
  { title: 'Fold blanket / straighten the bed.', sub: 'Makes the room look like someone who respects himself lives here.' },
  { title: 'Step straight into the shower (then quick AM skincare).', sub: 'You’ll feel like a completely different person 5 minutes from now.' }
];

const MICRO_ROOM_ZONES = [
  { id: 'zone_bed', label: 'Bed & blanket flat' },
  { id: 'zone_desk', label: 'Hostel desk cleared' },
  { id: 'zone_trash', label: 'Trash & wrappers binned' },
  { id: 'zone_laundry', label: 'Laundry & shoes lined up' }
];

const MICRO_AM_SKIN = [
  { id: 'am_cleanser', label: 'Cetaphil Gentle Cleanser' },
  { id: 'am_vitc', label: 'Plum Vitamin C Serum' },
  { id: 'am_dam', label: 'Cetaphil DAM Moisturizer' },
  { id: 'am_spf', label: 'UV Doux Silicone SPF 50+' }
];

const MICRO_PM_SKIN = [
  { id: 'pm_cleanser', label: 'Cetaphil Gentle Cleanser' },
  { id: 'pm_moist', label: 'Night Moisturizer (DAM)' }
];

const SOS_MICRO_ACTIONS = [
  'Walk to the sink and splash ice-cold water on your face and wrists for 20 seconds.',
  'Drop right now and do 20 slow, controlled pushups until your heart rate shifts.',
  'Put your phone face-down across the room and pick up the acoustic guitar for 3 minutes.',
  'Grab a trash bag and clear 5 stray items off your hostel desk and floor right now.',
  'Step out of your room into the corridor/terrace for 3 minutes of night air with zero phone.',
  'Drink one full glass of cold water and write 1 raw sentence in your Headspace check-in.'
];

// Personality & Real-World Edge (Zero perfumes, zero superficial vanity)
const PERSONALITY_ITEMS = [
  { id: 'social_courage', label: 'Initiated a real conversation / led room energy', tag: 'Social', xp: 25 },
  { id: 'calm_composure', label: 'Zero needy texting, zero spiraling, calm voice', tag: 'Composure', xp: 25 },
  { id: 'guitar_edge', label: '15m+ Acoustic Guitar (chords / full song rep)', tag: 'Skill', xp: 20 },
  { id: 'sharp_mind', label: '15m Non-medical reading, essay, or cinema with intent', tag: 'Depth', xp: 20 },
  { id: 'present_offline', label: 'Spent 30m+ out of hostel room with phone away', tag: 'Presence', xp: 15 }
];

const CORE_HABITS = [
  { id: 'anki_done', label: 'Anki FSRS / CoreBTR / Marrow block done', tag: 'NEET PG', xp: 35 },
  { id: 'gym_lift', label: 'Barbell / Strength session completed', tag: 'Body', xp: 40 },
  { id: 'builder_rep', label: 'Handled real work (Shiv Traders / app / admin)', tag: 'Agency', xp: 25 },
  { id: 'phone_away', label: 'Zero late-night doomscroll / phone off bed', tag: 'Control', xp: 25 },
  { id: 'zero_autopilot', label: 'Stayed under watchlist caps today', tag: 'Control', xp: 35 }
];

const DAILY_EDGE_REPS = [
  'Leave the hostel room for a 15-minute walk or chai solo with no phone — just breathe and be out in the world.',
  'Talk to one person on campus or OPD you normally walk past — hold easy eye contact and ask one genuine question.',
  'Play one acoustic song cleanly from start to finish without checking your screen.',
  'Clean one neglected corner of your room (wardrobe shelf, cables, or shoes) so your space feels sharp.',
  'During gang time or poker tonight, stay relaxed, listen well, and head back to sleep on your own terms.',
  'When a heavy thought hits tonight, write two honest lines here and do 20 pushups before deciding anything.'
];

const FOOD_PRESETS = [
  { id: 'power_shake', name: 'Signature Power Shake', desc: 'Amul milk · Pintola PB · MB Oats · Banana · Dry fruits', kcal: 720, p: 38, c: 84, f: 24, slot: 'Post-Workout' },
  { id: 'amul_protein', name: 'Amul Protein Shake / Lassi', desc: 'Fast hostel protein hit', kcal: 160, p: 20, c: 12, f: 3, slot: 'Snack' },
  { id: 'tandoori', name: 'Tandoori Chicken (Half)', desc: 'High-protein lean dinner', kcal: 480, p: 52, c: 8, f: 24, slot: 'Dinner' },
  { id: 'eggs_toast', name: '4 Boiled Eggs + 2 Toast', desc: 'Clean morning fuel', kcal: 420, p: 28, c: 32, f: 20, slot: 'Breakfast' },
  { id: 'mess_meal', name: 'Hostel Mess Meal', desc: 'Dal, 3 Roti, Sabzi, Rice', kcal: 540, p: 16, c: 86, f: 14, slot: 'Lunch' },
  { id: 'paneer_plate', name: 'Paneer Bhurji (150g)', desc: 'High-protein veg option', kcal: 430, p: 26, c: 14, f: 30, slot: 'Dinner' }
];

const MOOD_COACH = {
  5: { title: 'LOCKED IN · PRESS THE ADVANTAGE', text: 'Switch to Full-Build Day and hit the heavy stuff: lifting, study, or getting out in the world.' },
  4: { title: 'STEADY · QUIET COMPOUNDING', text: 'Keep The Floor locked in, tidy your space, eat right, and stack one solid personality rep.' },
  3: { title: 'RESTLESS · BREAK THE STUCK LOOP', text: 'Put the phone down for 5 minutes. Splash cold water, tidy your desk, or pick up the guitar.' },
  2: { title: 'HEAVY · STAY ON LOW-BATTERY MODE', text: 'Don’t demand perfection today. Win The Floor (brush, shower, 5-min tidy, eat once) — that counts as a 100% day right now.' },
  1: { title: 'DRAINED · JUST HIT THE 5-MIN RESET', text: 'You don’t need to fix your whole life tonight. Tap "5-Min Get-Up Reset" above, get your feet on the floor, and take it one minute at a time.' }
};

function getDefaultCategories() {
  return [
    { id: 'duty', name: 'Real Duty Hours', stealthName: 'Clinical Duty', group: 'productive', color: '#38bdf8', icon: 'stethoscope', mode: 'time', isPrivate: false, dailyCap: null, capUnit: 'mins', defaultMins: 60, targetMins: 420 },
    { id: 'study', name: 'Studying · NEET PG', stealthName: 'Study Focus', group: 'productive', color: '#818cf8', icon: 'book-open', mode: 'time', isPrivate: false, dailyCap: null, capUnit: 'mins', defaultMins: 45, targetMins: 240 },
    { id: 'gym', name: 'Gym / Barbell Lift', stealthName: 'Strength Training', group: 'productive', color: '#10b981', icon: 'dumbbell', mode: 'time', isPrivate: false, dailyCap: null, capUnit: 'mins', defaultMins: 60, targetMins: 60 },
    { id: 'craft', name: 'Guitar / Building', stealthName: 'Skill & Craft', group: 'productive', color: '#a78bfa', icon: 'music', mode: 'time', isPrivate: false, dailyCap: null, capUnit: 'mins', defaultMins: 30, targetMins: 30 },
    { id: 'gang', name: 'With the Gang', stealthName: 'Social Hangout', group: 'social', color: '#f59e0b', icon: 'users', mode: 'time', isPrivate: false, dailyCap: null, capUnit: 'mins', defaultMins: 45, targetMins: 75 },
    { id: 'poker', name: 'Playing Poker', stealthName: 'Game Session', group: 'social', color: '#d946ef', icon: 'dices', mode: 'time', isPrivate: false, dailyCap: null, capUnit: 'mins', defaultMins: 60, targetMins: 30 },
    { id: 'sleep', name: 'Sleep & Nap', stealthName: 'Sleep & Nap', group: 'essential', color: '#52525b', icon: 'moon', mode: 'time', isPrivate: false, dailyCap: null, capUnit: 'mins', defaultMins: 420, targetMins: 420 },
    { id: 'routine', name: 'Hygiene, Room & Meals', stealthName: 'Daily Routine', group: 'essential', color: '#14b8a6', icon: 'coffee', mode: 'time', isPrivate: false, dailyCap: null, capUnit: 'mins', defaultMins: 30, targetMins: 105 },
    { id: 'cigs', name: 'Cigarettes', stealthName: 'Air Break · C', group: 'reduce', color: '#f43f5e', icon: 'wind', mode: 'both', isPrivate: true, dailyCap: 3, capUnit: 'count', defaultMins: 10, targetMins: 15 },
    { id: 'joints', name: "Smoking J's", stealthName: 'Evening Break · J', group: 'reduce', color: '#fb923c', icon: 'flame', mode: 'both', isPrivate: true, dailyCap: 1, capUnit: 'count', defaultMins: 25, targetMins: 20 },
    { id: 'procrast', name: 'Procrastination', stealthName: 'Idle / Drift', group: 'reduce', color: '#eab308', icon: 'hourglass', mode: 'time', isPrivate: false, dailyCap: 45, capUnit: 'mins', defaultMins: 30, targetMins: 30 },
    { id: 'private_reset', name: 'Solo Habit', stealthName: 'Rest · Z', group: 'reduce', color: '#ec4899', icon: 'shield', mode: 'both', isPrivate: true, dailyCap: 0, capUnit: 'count', defaultMins: 15, targetMins: 0 }
  ];
}
