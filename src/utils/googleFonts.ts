export const POPULAR_GOOGLE_FONTS = [
  { name: 'Inter', category: 'Sans Serif', sample: 'Clean & Modern' },
  { name: 'Outfit', category: 'Sans Serif', sample: 'Bold & Geometric' },
  { name: 'Roboto', category: 'Sans Serif', sample: 'Standard & Crisp' },
  { name: 'Montserrat', category: 'Sans Serif', sample: 'Geometric Display' },
  { name: 'Open Sans', category: 'Sans Serif', sample: 'Friendly & Readable' },
  { name: 'Poppins', category: 'Sans Serif', sample: 'Rounded & Geometric' },
  { name: 'Raleway', category: 'Sans Serif', sample: 'Elegant Thin' },
  { name: 'Playfair Display', category: 'Serif', sample: 'Classic Editorial' },
  { name: 'Plus Jakarta Sans', category: 'Sans Serif', sample: 'Dynamic UI' },
  { name: 'Lora', category: 'Serif', sample: 'Sophisticated Book' },
  { name: 'Merriweather', category: 'Serif', sample: 'Traditional Editorial' },
  { name: 'Nunito', category: 'Sans Serif', sample: 'Balanced Rounded' },
  { name: 'Quicksand', category: 'Sans Serif', sample: 'Light Geometric' },
];

export const loadGoogleFont = (fontName: string) => {
  if (!fontName || typeof document === 'undefined') return;
  // Skip standard system fonts
  const systemFonts = ['system-ui', '-apple-system', 'sans-serif', 'serif', 'monospace'];
  if (systemFonts.includes(fontName.toLowerCase())) return;

  const linkId = `google-font-${fontName.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
  if (document.getElementById(linkId)) return;

  try {
    const link = document.createElement('link');
    link.id = linkId;
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(fontName)}:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap`;
    document.head.appendChild(link);
  } catch (e) {
    console.error('Failed to load Google Font:', fontName, e);
  }
};

export const loadFontsForTypography = (titleFont?: string, bodyFont?: string, customFonts?: string[]) => {
  if (titleFont) loadGoogleFont(titleFont);
  if (bodyFont) loadGoogleFont(bodyFont);
  if (customFonts && Array.isArray(customFonts)) {
    customFonts.forEach(f => loadGoogleFont(f));
  }
};
