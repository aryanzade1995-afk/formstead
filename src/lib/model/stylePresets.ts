// Keep the established character keys for theme, pricing and project compatibility.
export const STYLE_PRESETS = {
  "kerala-contemporary": {
    "title": "Kerala Contemporary",
    "body": "Timber porticos and layered shade.",
    "accent": "D05",
    "materialPalette": "warm-timber"
  },
  "urban-premium": {
    "title": "Modern Brutalist",
    "body": "Bold stone piers and deep window recesses.",
    "accent": "D08",
    "materialPalette": "stone-metal"
  },
  "minimal-indian": {
    "title": "Japandi",
    "body": "Pale finishes, timber screens and simple horizontal lines.",
    "accent": "D03",
    "materialPalette": "warm-timber"
  },
  "resort-luxury": {
    "title": "Mediterranean",
    "body": "Light walls, garden terraces and shaded colonnades.",
    "accent": "D05",
    "materialPalette": "light-mineral"
  },
  "neo-classical": {
    "title": "Neo-Classical",
    "body": "Formal entry, projecting bands and stone columns.",
    "accent": "D06",
    "materialPalette": "light-mineral"
  },
  "luxury-indian": {
    "title": "Luxury Minimalist",
    "body": "Glazed bays, floating frames and restrained stone.",
    "accent": "D02",
    "materialPalette": "stone-metal"
  },
  "modern-indian": {
    "title": "Indian Heritage Modern",
    "body": "Filtered daylight through jaali screens and warm entrance frames.",
    "accent": "D10",
    "materialPalette": "warm-timber"
  }
} as const
export const stylePreset=(id:string)=>Object.hasOwn(STYLE_PRESETS,id)?STYLE_PRESETS[id as keyof typeof STYLE_PRESETS]:undefined
