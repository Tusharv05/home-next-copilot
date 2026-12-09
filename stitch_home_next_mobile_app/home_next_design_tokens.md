# Home Next — Exported Design Tokens

Colours and type styles exported in W3C Design Tokens format (`$value` / `$type`) and CSS custom properties, matching `tailwind.config.js` and `DESIGN.md`.

## W3C Design Tokens (JSON)

```json
{
  "color": {
    "primary": { "$value": "#6E42E5", "$type": "color", "$description": "Primary vibrant purple accent (buttons, active states, links)" },
    "on-primary": { "$value": "#FFFFFF", "$type": "color" },
    "primary-container": { "$value": "#EFEAFE", "$type": "color", "$description": "Soft lavender highlight strips and selected chips" },
    "on-primary-container": { "$value": "#3B1E8A", "$type": "color" },
    "surface": { "$value": "#FFFFFF", "$type": "color", "$description": "Card and bar background" },
    "on-surface": { "$value": "#111111", "$type": "color", "$description": "Primary text" },
    "surface-page": { "$value": "#F6F6F7", "$type": "color", "$description": "Page canvas background" },
    "on-surface-variant": { "$value": "#6B6F76", "$type": "color", "$description": "Secondary text and muted labels" },
    "outline": { "$value": "#D9DCE1", "$type": "color", "$description": "1 px card and input borders" },
    "warning-container": { "$value": "#FEF3C7", "$type": "color", "$description": "Home Next reminder card and High demand / Due soon tags" },
    "on-warning-container": { "$value": "#B45309", "$type": "color" },
    "success": { "$value": "#1F7A4D", "$type": "color" },
    "on-success": { "$value": "#FFFFFF", "$type": "color" },
    "error": { "$value": "#B42318", "$type": "color" },
    "on-error": { "$value": "#FFFFFF", "$type": "color" }
  },
  "typography": {
    "fontFamily": {
      "sans": { "$value": "Inter, sans-serif", "$type": "fontFamily" }
    },
    "title-lg": {
      "$type": "typography",
      "$value": { "fontFamily": "Inter", "fontSize": "20px", "lineHeight": "28px", "fontWeight": 600, "letterSpacing": "-0.2px" }
    },
    "title-md": {
      "$type": "typography",
      "$value": { "fontFamily": "Inter", "fontSize": "18px", "lineHeight": "24px", "fontWeight": 600, "letterSpacing": "-0.1px" }
    },
    "title-sm": {
      "$type": "typography",
      "$value": { "fontFamily": "Inter", "fontSize": "16px", "lineHeight": "22px", "fontWeight": 600, "letterSpacing": "0px" }
    },
    "body-md": {
      "$type": "typography",
      "$value": { "fontFamily": "Inter", "fontSize": "14px", "lineHeight": "20px", "fontWeight": 400, "letterSpacing": "0px" }
    },
    "label-lg": {
      "$type": "typography",
      "$value": { "fontFamily": "Inter", "fontSize": "14px", "lineHeight": "20px", "fontWeight": 600, "letterSpacing": "0px" }
    },
    "caption": {
      "$type": "typography",
      "$value": { "fontFamily": "Inter", "fontSize": "12px", "lineHeight": "16px", "fontWeight": 400, "letterSpacing": "0px" }
    },
    "caption-medium": {
      "$type": "typography",
      "$value": { "fontFamily": "Inter", "fontSize": "12px", "lineHeight": "16px", "fontWeight": 500, "letterSpacing": "0px" }
    }
  },
  "radius": {
    "sm": { "$value": "8px", "$type": "dimension", "$description": "Add / stepper buttons and time slots" },
    "md": { "$value": "12px", "$type": "dimension", "$description": "Cards, inputs, primary buttons" },
    "lg": { "$value": "16px", "$type": "dimension", "$description": "Bottom sheets" },
    "full": { "$value": "9999px", "$type": "dimension", "$description": "Chips and pills" }
  },
  "spacing": {
    "xs": { "$value": "4px", "$type": "dimension" },
    "sm": { "$value": "8px", "$type": "dimension" },
    "md": { "$value": "12px", "$type": "dimension" },
    "lg": { "$value": "16px", "$type": "dimension" },
    "xl": { "$value": "24px", "$type": "dimension" },
    "2xl": { "$value": "32px", "$type": "dimension" }
  }
}
```

## CSS Custom Properties

```css
:root {
  --color-primary: #6E42E5;
  --color-on-primary: #FFFFFF;
  --color-primary-container: #EFEAFE;
  --color-on-primary-container: #3B1E8A;
  --color-surface: #FFFFFF;
  --color-on-surface: #111111;
  --color-surface-page: #F6F6F7;
  --color-on-surface-variant: #6B6F76;
  --color-outline: #D9DCE1;
  --color-warning-container: #FEF3C7;
  --color-on-warning-container: #B45309;
  --color-success: #1F7A4D;
  --color-error: #B42318;

  --font-sans: "Inter", sans-serif;
  --text-title-lg: 600 20px/28px var(--font-sans);
  --text-title-md: 600 18px/24px var(--font-sans);
  --text-title-sm: 600 16px/22px var(--font-sans);
  --text-body-md: 400 14px/20px var(--font-sans);
  --text-label-lg: 600 14px/20px var(--font-sans);
  --text-caption: 400 12px/16px var(--font-sans);
  --text-caption-medium: 500 12px/16px var(--font-sans);

  --radius-sm: 8px;
  --radius-md: 12px;
  --radius-lg: 16px;
}
```
