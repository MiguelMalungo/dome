/** A line of copy as HTML: “CO₂” with a real subscript (the font has no ₂), and “mantém-no” kept on one line. */
export const typeset = (s: string) => s.replace(/₂/g, '<sub>2</sub>').replace(/\p{L}+(?:-\p{L}+)+/gu, '<span class="whole">$&</span>');
