// Demo mode ke liye: chhote asli PDF banata hai (koi library nahi) aur
// kuch sample material deta hai, taaki app khaali na dikhe.

/** Minimal valid PDF (ek page, Helvetica text). Sab ASCII rehna chahiye. */
export function makePdf(lines) {
  const escPdf = (s) => String(s).replace(/([\\()])/g, '\\$1').replace(/[^\x20-\x7E]/g, '?');
  let content = '';
  let y = 790;
  for (const raw of lines) {
    const isHead = raw.startsWith('# ');
    const text = isHead ? raw.slice(2) : raw;
    const size = isHead ? 20 : 12;
    content += `BT /F1 ${size} Tf 56 ${y} Td (${escPdf(text)}) Tj ET\n`;
    y -= isHead ? 34 : 20;
  }
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    `<< /Length ${content.length} >>\nstream\n${content}endstream`
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefAt = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) pdf += String(off).padStart(10, '0') + ' 00000 n \n';
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`;
  return pdf;
}

export function pdfDataUrl(lines) {
  const bytes = new TextEncoder().encode(makePdf(lines));
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return 'data:application/pdf;base64,' + btoa(binary);
}

const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString();

export const SEED_NOTES = [
  {
    ownerId: 'seed-user-riya',
    ownerName: 'Riya',
    title: 'Electrostatics — full chapter, formula sheet ke saath',
    subject: 'Physics',
    classLevel: 'Class 12',
    kind: 'notes',
    description: 'Poore chapter ke short notes: Coulomb ka law, electric field, Gauss theorem, capacitor aur numericals ke solved examples. Last page par saare formulas ek jagah.',
    daysAgo: 2,
    seedRatings: [5, 5, 4, 5, 5],
    lines: [
      '# Electrostatics — Class 12',
      'Coulomb ka law: F = k q1 q2 / r^2',
      'Electric field E = F / q, unit N/C',
      'Gauss theorem: total flux = q / epsilon0',
      'Capacitor: C = Q / V, energy = 1/2 C V^2',
      'Series me 1/C = 1/C1 + 1/C2, parallel me C = C1 + C2',
      'Numericals page 4 se 9 tak solved hain'
    ]
  },
  {
    ownerId: 'seed-user-aman',
    ownerName: 'Aman',
    title: 'Organic Chemistry — reaction map (aldehyde, ketone, acid)',
    subject: 'Chemistry',
    classLevel: 'Class 12',
    kind: 'notes',
    description: 'Aldehyde, ketone aur carboxylic acid ke saare naam wale reactions ek map me. Board ke liye kaun se reactions baar baar aate hain, wo highlight kiye hain.',
    daysAgo: 5,
    seedRatings: [4, 4, 5, 3],
    lines: [
      '# Organic Chemistry — Reaction Map',
      'Aldehyde + Tollens reagent -> silver mirror',
      'Ketone + NaHSO3 -> bisulfite addition',
      'Cannizzaro: aldehyde without alpha-H + conc. NaOH',
      'Aldol condensation: aldehyde/ketone with alpha-H',
      'Carboxylic acid + alcohol (H2SO4) -> ester',
      'Board ke liye important: 6 reactions page 2 par'
    ]
  },
  {
    ownerId: 'seed-user-sneha',
    ownerName: 'Sneha',
    title: 'Indian Economy 1991 se aaj tak — one page timeline',
    subject: 'Economics',
    classLevel: 'Class 11',
    kind: 'notes',
    description: 'LPG reforms se lekar ab tak ki badi ghatnayein ek timeline me: 1991 crisis, liberalisation, GST, demonetisation.',
    daysAgo: 9,
    seedRatings: [5, 4],
    lines: [
      '# Indian Economy — Timeline',
      '1991: balance of payment crisis, LPG reforms',
      '1991: rupee devaluation, license raj khatam',
      '2016: demonetisation (Nov 2016)',
      '2017: GST launch (1 July 2017)',
      '2020: COVID lockdown, GDP contraction',
      'Exam tip: har event ke saath ek line ka reason likho'
    ]
  },
  {
    ownerId: 'seed-user-aman',
    ownerName: 'Aman',
    title: 'Light — 15 practice questions (answers ke saath)',
    subject: 'Physics',
    classLevel: 'Class 10',
    kind: 'questions',
    description: 'Reflection, refraction, lens formula aur power ke board-style sawaal. Answers last page par.',
    daysAgo: 1,
    seedRatings: [5, 4, 5],
    lines: [
      '# Light — Practice Questions',
      'Q1. Concave mirror ka focal length 15 cm hai, image kahan banegi?',
      'Q2. Lens formula likho aur ek example solve karo',
      'Q3. Power of lens ka formula aur unit',
      'Q4. Refractive index ka matlab samjhao',
      'Q5-Q15 page 2 aur 3 par',
      'Answers page 4'
    ]
  },
  {
    ownerId: 'seed-user-sneha',
    ownerName: 'Sneha',
    title: 'Carbon compounds — ek page ka mind map',
    subject: 'Chemistry',
    classLevel: 'Class 10',
    kind: 'mindmap',
    description: 'Carbon ke saare compounds ek page par: homologous series, functional groups, reactions. Revision se pehle 2 minute me poora chapter.',
    daysAgo: 3,
    seedRatings: [4, 5],
    lines: [
      '# Carbon Compounds — Mind Map',
      'Carbon: tetravalent, catenation, allotropes',
      'Homologous series: alkane, alkene, alkyne',
      'Functional groups: alcohol, aldehyde, ketone, acid',
      'Reactions: combustion, addition, substitution',
      'Ethanol aur ethanoic acid ke uses',
      'Soaps aur detergents'
    ]
  }
];
