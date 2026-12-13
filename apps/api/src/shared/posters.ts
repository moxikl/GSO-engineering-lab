// The web preview and clients that publish without choosing a cover use the same defaults.
export const posterTemplates = [
  { id: 'idea', src: '/covers/idea-bulb.webp', de: 'Idee', en: 'Idea' },
  { id: 'robotics', src: '/covers/idea-robotics.webp', de: 'Robotik', en: 'Robotics' },
  { id: 'games', src: '/covers/idea-games.webp', de: 'Spiele', en: 'Games' },
  { id: 'design', src: '/covers/idea-design.webp', de: 'Design', en: 'Design' },
  { id: 'ai', src: '/covers/idea-ai.webp', de: 'KI', en: 'AI' },
  { id: 'electronics', src: '/covers/idea-electronics.webp', de: 'Elektronik', en: 'Electronics' },
  { id: 'talk', src: '/covers/idea-talk.webp', de: 'Vortrag', en: 'Talk' },
  { id: 'code', src: '/covers/idea-code.webp', de: 'Code', en: 'Code' },
  { id: 'hackathon', src: '/covers/idea-hackathon.webp', de: 'Hackathon', en: 'Hackathon' },
] as const;

export type PosterTemplate = typeof posterTemplates[number];

const topics: Record<Exclude<PosterTemplate['id'], 'idea'>, RegExp> = {
  robotics: /robot|drohne|drone/i,
  games: /game|\bspiel|gaming|minecraft|godot|\bunity\b|pixel[ -]?art/i,
  design: /design|figma|grafik|typograf|illustration|\b(?:ui|ux)\b/i,
  code: /hello,? world|programmier|programming|open[ -]?source|code|coding|python|javascript|webseite|website|\bapp\b/i,
  electronics: /build night|arduino|raspberry|elektronik|electronic|hardware|schaltung|circuit|löten|solder|microcontroller|esp32/i,
  talk: /demo day|vortrag|präsentation|presentation|podcast|pitch|\btalk\b/i,
  ai: /\b(?:ai|ki|llm|gpt)\b|machine learning|künstliche intelligenz|sprachmodell|chatgpt/i,
  hackathon: /hackathon|hackday|hack day/i,
};

export function suggestPoster(title: string): PosterTemplate {
  return posterTemplates.find(poster => poster.id !== 'idea' && topics[poster.id].test(title)) ?? posterTemplates[0];
}
