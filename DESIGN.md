---
name: GSO Engineering Lab
description: A student tech community in Cologne with interactive posters, an event calendar and project ideas.
colors:
  canvas: "#141416"
  ink: "#fafafa"
  muted: "#afafb7"
  accent: "#9abbff"
  wash: "#2b3450"
  border: "#ffffff19"
  card: "#202023"
  focus: "#99c5ff"
  admin-canvas: "#151515"
  admin-ink: "#f7f7f5"
  admin-field: "#292929"
  admin-panel: "#242424"
  focus-mint: "#b7d9d3"
  error: "#ffb0ab"
  error-on-light: "#92283a"
  plum-page: "#321e3e"
  teal-page: "#123b3b"
  slate-page: "#1f2935"
  red-page: "#321b1e"
  red-ink: "#fff6f3"
  red-muted: "#dfc4c2"
  red-line: "#765054"
  blue-page: "#e2e7f8"
  amber-page: "#efe4cd"
  graphite-page: "#272627"
  blue-ink: "#1f2742"
  amber-ink: "#352c1d"
typography:
  display:
    fontFamily: "Inter Variable, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: "min(6.6vw, 92px)"
    fontWeight: 550
    lineHeight: 1
    letterSpacing: "-0.06em"
  headline:
    fontFamily: "Inter Variable, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: "34px"
    fontWeight: 660
    lineHeight: 1.12
    letterSpacing: "-0.045em"
  detail-title:
    fontFamily: "Inter Variable, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: "clamp(34px, 4.3vw, 52px)"
    fontWeight: 660
    lineHeight: 1.06
    letterSpacing: "-0.04em"
  body:
    fontFamily: "Inter Variable, -apple-system, BlinkMacSystemFont, Segoe UI, Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Inter Variable, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.4
rounded:
  small: "8px"
  control: "9px"
  fact: "11px"
  cover: "15px"
  feature: "16px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "20px"
  xl: "24px"
  section: "80px"
components:
  public-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.canvas}"
    rounded: "99px"
    padding: "12px 23px"
    height: "48px"
  admin-primary:
    backgroundColor: "{colors.admin-ink}"
    textColor: "{colors.admin-canvas}"
    rounded: "{rounded.control}"
    padding: "11px 15px"
    height: "46px"
  admin-field:
    backgroundColor: "{colors.admin-field}"
    textColor: "{colors.admin-ink}"
    rounded: "{rounded.small}"
    height: "45px"
  nav-link:
    textColor: "{colors.ink}"
    padding: "12px 0"
  event-card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.feature}"
    padding: "16px 16px 16px 20px"
  idea-card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.feature}"
  detail-fact-tile:
    rounded: "{rounded.fact}"
    width: "58px"
    height: "58px"
---

# GSO Engineering Lab

## Public identity

Students at Georg-Simon-Ohm-Berufskolleg in Cologne run the Lab. Its mark combines a stack of circuit boards with an omega and a power button. The omega refers to the school's namesake.

The home page, collections and interests survey use off-white text on charcoal. A blue, lilac and pink gradient connects the top of the mark to the word “Lab”. The posters supply most of the color. Give the primary action a white pill shape. Use pale blue focus outlines on charcoal, mint on dark story pages and blue on light ones.

## Story colors

Preset and uploaded covers set the background for the entire detail page, including header and footer. Use dark ink on blue and amber, and pale ink on plum, teal, slate, red and graphite. New posters use a dark canvas with a soft tint from the chosen illustration. Set the actual title in the space above the illustration. Uploaded covers use a sampled color with a graphite fallback.

## Typography and layout

Use Inter Variable throughout. Center the two-line Engineering Lab heading below the school and city. Arrange nine square posters around the introduction and actions. At 760px and narrower, show three posters above and three below. Keep all nine topics available in the dialog.

The header spans up to 1536px and the introduction up to 1520px. Collections and the footer share a 936px maximum width. Upcoming Events appear first, followed by Ideas and Blog posts. When there is nothing to preview, show links to the three sections with a calendar, light bulb and pencil. The optional interests survey pairs a translucent lilac computer with a chrome cursor. Its pixel smile echoes the “Hello, World!” poster.

Event and Blog lists keep a date rail on wide screens. Ideas use three columns, two below 900px and one below 480px. Wrap long titles, preserve the cover crop and keep voting separate from the link.

The detail stage places a large square cover beside title and content. Event facts group date/time and place into icon-backed rows with 58px tiles. The long description follows. At 690px, detail content stacks title, cover, facts, actions, body, and source context. The date rail disappears at that width, but Event cards keep time and place in the card. Navigation collapses to a menu at 760px. Keep the language controls visible. The menu takes keyboard focus when opened and returns focus to its button on Escape.

## Navigation and actions

The main navigation links to Home, Events, Ideas and Blog. The participation link opens the optional interests survey. The language switch exposes the selected language. The admin opens by direct URL only.

Each poster opens a project prompt. The previous and next buttons and the arrow keys cycle through the prompts. Escape closes the dialog and restores focus. Opening a draft prefills only the editable title. Publication requires a separate action. Keep these prompts out of the event calendar until someone schedules an event.

### Collections and details

Event rows pair a dotted timeline with a charcoal card, square cover, time, title, classroom, and Going count when present. A segmented control switches between upcoming and past Events. The empty upcoming calendar invites visitors to suggest a workshop. Idea cards put the cover above published date, title, short description and vote action. The Event detail shows clear date and classroom rows, an anonymous Going action for scheduled events, and calendar and map actions only when their information exists. Idea detail uses the same cover-led stage, shows its publication date and includes a vote action. The public Idea form has labeled fields, a visibility note, and a poster preview. Match the motif to the title until the author chooses a cover. Save that choice with the Idea. Cover images are decorative beside real text.

### Admin

Admin login is a narrow single-field screen. The admin manages Events, Ideas, Blog posts and survey responses. The editor shows a title-first form, a cover preview, preset covers and image upload. Event date, time, classroom, category, and description fields are grouped for scanning. Labeled date and time popovers support localized choices. Primary save or publish actions are off-white. Secondary actions stay dark. Error text appears next to the relevant form area.

## Do's and Don'ts

### Do:

- **Do** use the selected Event cover across a public card, detail page, and admin preview. Keep saved covers. Use the same title-based suggestion in the editor and public views when no cover is saved.
- **Do** allow each public detail tone to change the whole shell, with dark text on blue and amber.
- **Do** keep Event date, time, and place visible and truthful, including requested school rooms.
- **Do** keep German and English text, keyboard focus, and reduced-motion behavior usable.

### Don't:

- **Don't** introduce Projects, Seasons, registration, or member workflows into the current public navigation.
- **Don't** present the Lab mark as an official school seal.
- **Don't** turn the admin into a cover-colored page. The preview image carries that color.
- **Don't** use imagery to imply confirmed speakers, attendees, or rooms.
