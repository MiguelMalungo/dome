// Business details shown on the site. Empty values are hidden automatically.
export const business = {
  name: 'D’OME',
  email: 'domehomept@gmail.com',
  phone: '', // e.g. +351 9xx xxx xxx
  instagram: '', // full URL
  // Quote form endpoint. FormSubmit (formsubmit.co) relays posts to email on static hosting.
  // Leave empty to fall back to Netlify Forms.
  formAction: 'https://formsubmit.co/domehomept@gmail.com',
  formCc: 'miguelferrazguedes@mail.grokbot.com',
  formSubject: 'Novo pedido de orçamento — domehome.pt',
};

// Dome geometry used for the specs on the site (3V 5/8 geodesic dome), in metres.
// Numbers come from scripts/illustrations/render.py + the calculation in docs/business-brief.md.
// `a` and `b`: the two equal sides and the base of each structure triangle.
export const models = [
  { id: '4', diameter: 4, floor: 12.6, height: 2.4, a: [0.84, 0.82], b: [0.71, 0.82] },
  { id: '6', diameter: 6, floor: 28.3, height: 3.6, a: [1.26, 1.23], b: [1.06, 1.23] },
  { id: '8', diameter: 8, floor: 50.3, height: 4.8, a: [1.67, 1.64], b: [1.42, 1.64] },
] as const;
