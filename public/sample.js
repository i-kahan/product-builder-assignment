import { historyLines } from './cases.js';

// Sample landlord for the demo. Invented people and phone numbers.
export const SAMPLE_RULES = {
  landlordPhone: '050-555-0100',
  cap: 500,
  urgentCap: 1500,
  hours: { start: 8, end: 20 },
  clauses: [
    { id: 'systems', title: 'Plumbing, drains, electricity, boiler, walls', payer: 'landlord', text: '7.1 The landlord repairs faults from normal wear in the plumbing, drains, electricity, boiler and walls, including damp and mold.' },
    { id: 'fixtures', title: 'Doors, windows, locks, kitchen cabinets', payer: 'landlord', text: '7.2 The landlord repairs doors, windows, shutters, locks and fitted cabinets that fail from normal wear.' },
    { id: 'appliances', title: 'Appliances supplied with the apartment', payer: 'landlord', text: '7.3 The landlord repairs the air conditioner, oven, stove and refrigerator supplied with the apartment.' },
    { id: 'consumables', title: 'Light bulbs, batteries, filters', payer: 'tenant', text: '8.1 The tenant replaces light bulbs, batteries and remote controls, and cleans the AC filters.' },
    { id: 'keys', title: 'Lost keys and lockouts', payer: 'tenant', text: '8.2 The tenant pays for lost keys, being locked out, and replacing a lock because of a lost key.' },
    { id: 'misuse', title: 'Damage by the tenant, guests or pets', payer: 'tenant', text: '8.3 The tenant repairs damage caused by the tenant, guests or pets beyond normal wear.' },
    { id: 'own', title: 'Things the tenant brought', payer: 'tenant', text: '8.4 The tenant repairs their own furniture and appliances, including the washing machine.' },
    { id: 'shared', title: 'Shared building property', payer: 'building', text: '9.1 Faults in shared property (stairs, lift, intercom, roof, main pipes) go to the building committee.' },
  ],
  contacts: {
    plumbing: { label: 'Plumbing', name: 'Yossi the plumber', phone: '050-555-0101', self: false },
    boiler: { label: 'Boiler', name: 'Yossi the plumber', phone: '050-555-0101', self: false },
    electricity: { label: 'Electricity', name: 'Rami the electrician', phone: '050-555-0102', self: false },
    ac: { label: 'Air conditioning', name: 'Cool-Air Eli', phone: '050-555-0103', self: false },
    appliance: { label: 'Appliances', name: 'Moshe appliances', phone: '050-555-0104', self: false },
    lock: { label: 'Locks and doors', name: 'Shlomi the locksmith', phone: '050-555-0105', self: false },
    walls: { label: 'Walls, damp, windows', name: 'Avi the handyman', phone: '050-555-0106', self: false },
    gas: { label: 'Gas', name: 'Gal, licensed gas technician', phone: '050-555-0107', self: false },
    pests: { label: 'Pest control', name: 'Clean-Home Tal', phone: '050-555-0108', self: false },
    committee: { label: 'Building committee', name: 'Shula, building committee', phone: '050-555-0109', self: false },
    general: { label: 'Anything else', name: 'Avi the handyman', phone: '050-555-0106', self: false },
  },
};

/** The apartment of the tenant on the phone. */
export const TENANT_APARTMENT = 'Herzl 12';

export const SAMPLE_CASES = [
  { id: 'oven', when: 'This week', apartment: 'Bialik 5', title: 'Oven turns on but does not heat', outcome: 'The technician\'s quote is over your limit', cost: 720, status: 'ask', question: 'quote' },
  { id: 'toilet', when: 'This week', apartment: 'Bialik 5', title: 'Toilet keeps running', outcome: 'Fixed within your limit, receipt received', cost: 350, status: 'ask', question: 'receipt' },
  { id: 'intercom', when: 'This week', apartment: 'Bialik 5', title: 'Intercom does not work', outcome: 'Sent to the building committee', cost: 0, status: 'open', question: null },
  { id: 'boiler-2', when: 'September', apartment: TENANT_APARTMENT, title: 'Boiler leak', outcome: 'patched again by the plumber', cost: 400, status: 'done', question: null },
  { id: 'drain', when: 'May', apartment: TENANT_APARTMENT, title: 'Shower drain blocked', outcome: 'hair removed', cost: 300, status: 'done', question: null },
  { id: 'boiler-1', when: 'March', apartment: TENANT_APARTMENT, title: 'Boiler leak', outcome: 'patched by the plumber', cost: 400, status: 'done', question: null },
];

export const SAMPLE_HISTORY = historyLines(SAMPLE_CASES, TENANT_APARTMENT);
