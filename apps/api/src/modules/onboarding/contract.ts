import { z } from 'zod';

export const CURRENT_VERSION = 'v1';
export const topics = ['ai', 'robotics', 'web', 'games', 'electronics', 'security', 'other'] as const;
export const motives = ['basics', 'build', 'solve', 'people', 'career'] as const;
export const experiences = ['newcomer', 'tried', 'project'] as const;
export const formats = ['workshop', 'build_night', 'talk', 'project', 'browsing'] as const;
export const steps = ['topics', 'motivation', 'experience', 'format', 'contact', 'review'] as const;
export type Step = typeof steps[number];
export type Language = 'de' | 'en';
export function safeProjectUrl(value: string) {
  try { const url = new URL(value.trim()); return url.protocol === 'https:' && !url.username && !url.password ? value.trim() : null; } catch { return null; }
}
const text = (max: number) => z.string().trim().max(max);
const unique = <T extends string>(values: T[]) => new Set(values).size === values.length;
export const topicsSchema = z.object({ skip: z.boolean(), choices: z.array(z.enum(topics)).max(3).refine(unique), other: text(80) }).strict().superRefine((v, ctx) => {
  if (v.skip ? v.choices.length || v.other : !v.choices.length) ctx.addIssue({ code: 'custom', path: ['choices'], message: 'CHOOSE_OR_SKIP' });
  if (v.choices.includes('other') !== Boolean(v.other)) ctx.addIssue({ code: 'custom', path: ['other'], message: 'OTHER_REQUIRED' });
});
export const motivationSchema = z.object({ skip: z.boolean(), choices: z.array(z.enum(motives)).max(2).refine(unique), text: text(300) }).strict().superRefine((v, ctx) => {
  if (v.skip ? v.choices.length || v.text : !v.choices.length && !v.text) ctx.addIssue({ code: 'custom', path: ['choices'], message: 'CHOOSE_OR_SKIP' });
});
export const experienceSchema = z.object({ skip: z.boolean(), level: z.enum(experiences).nullable(), wish: text(300), example: text(500), url: text(500) }).strict().superRefine((v, ctx) => {
  if (v.skip ? v.level || v.wish || v.example || v.url : !v.level) ctx.addIssue({ code: 'custom', path: ['level'], message: 'CHOOSE_OR_SKIP' });
  if (v.level === 'newcomer' ? v.example || v.url : v.wish) ctx.addIssue({ code: 'custom', path: [v.level === 'newcomer' ? 'example' : 'wish'], message: 'INACTIVE_FIELD' });
  if (v.url) {
    if (!safeProjectUrl(v.url)) ctx.addIssue({ code: 'custom', path: ['url'], message: 'HTTPS_REQUIRED' });
  }
});
export const formatSchema = z.object({ skip: z.boolean(), choices: z.array(z.enum(formats)).max(2).refine(unique) }).strict().superRefine((v, ctx) => {
  if (v.skip ? v.choices.length : !v.choices.length) ctx.addIssue({ code: 'custom', path: ['choices'], message: 'CHOOSE_OR_SKIP' });
  if (v.choices.includes('browsing') && v.choices.length > 1) ctx.addIssue({ code: 'custom', path: ['choices'], message: 'BROWSING_EXCLUSIVE' });
});
export const contactSchema = z.object({ name: text(80), channel: z.enum(['email', 'discord']), value: text(254), permission: z.boolean() }).strict().superRefine((v, ctx) => {
  if (!v.value) return;
  if (!v.permission) ctx.addIssue({ code: 'custom', path: ['permission'], message: 'PERMISSION_REQUIRED' });
  if (v.channel === 'email' && !z.email().safeParse(v.value).success || v.channel === 'discord' && v.value.length > 100) ctx.addIssue({ code: 'custom', path: ['value'], message: 'INVALID_CONTACT' });
});
export const answersSchema = z.object({ language: z.enum(['de', 'en']), topics: topicsSchema, motivation: motivationSchema, experience: experienceSchema, format: formatSchema, contact: contactSchema }).strict().refine(v => !v.topics.skip || !v.motivation.skip || !v.experience.skip || !v.format.skip, { path: ['topics'], message: 'ONE_ANSWER_REQUIRED' });
export type Answers = z.infer<typeof answersSchema>;
// Drafts may contain an unfinished question; field bounds and types still apply.
export const draftAnswersSchema = z.object({ language: z.enum(['de', 'en']), topics: z.object(topicsSchema.shape).strict(), motivation: z.object(motivationSchema.shape).strict(), experience: z.object(experienceSchema.shape).strict(), format: z.object(formatSchema.shape).strict(), contact: z.object(contactSchema.shape).strict() }).strict();
export const submissionSchema = z.object({ submissionId: z.uuid(), expectedRevision: z.number().int().min(0), answers: answersSchema, runId: z.uuid().optional() }).strict();
export type Submission = z.infer<typeof submissionSchema>;
export const revisionSchema = z.object({ expectedRevision: z.number().int().min(1) }).strict();
export function emptyAnswers(language: Language = 'de'): Answers {
  return { language, topics: { skip: true, choices: [], other: '' }, motivation: { skip: true, choices: [], text: '' }, experience: { skip: true, level: null, wish: '', example: '', url: '' }, format: { skip: true, choices: [] }, contact: { name: '', channel: 'email', value: '', permission: false } };
}
export function statuses(a: Answers) {
  const detail = (active: boolean, value: string) => !active ? 'not_applicable' : value ? 'answered' : 'skipped';
  return { topics: a.topics.skip ? 'skipped' : 'answered', motivation: a.motivation.skip ? 'skipped' : 'answered', experience: a.experience.skip ? 'skipped' : 'answered', format: a.format.skip ? 'skipped' : 'answered', wish: detail(a.experience.level === 'newcomer', a.experience.wish), example: detail(a.experience.level === 'tried' || a.experience.level === 'project', a.experience.example), url: detail(a.experience.level === 'tried' || a.experience.level === 'project', a.experience.url) };
}
export function publicAnswers(a: Answers) {
  const { contact: _contact, ...answers } = a;
  void _contact;
  return { ...answers, statuses: statuses(a) };
}
export type StoredAnswers = ReturnType<typeof publicAnswers>;
export interface Reply { id: string; revision: number; createdAt: string; updatedAt: string; answers: Answers; expiresAt: string }
export const replySchema = z.object({ id: z.uuid(), revision: z.number().int().min(1), createdAt: z.iso.datetime(), updatedAt: z.iso.datetime(), answers: answersSchema, expiresAt: z.iso.datetime() }).strict();
export const readReplySchema = z.object({ response: replySchema.nullable(), context: z.string().length(64) }).strict();
export const sessionSchema = readReplySchema.extend({ secret: z.string().regex(/^[A-Za-z0-9_-]{43}$/), expiresAt: z.iso.datetime() });
export const confirmationSchema = z.object({ id: z.uuid(), revision: z.number().int().min(1), confirmedAt: z.iso.datetime(), replayed: z.boolean() }).strict();
const statusSchema = z.enum(['answered', 'skipped', 'not_applicable']);
export const storedAnswersSchema = z.object({ language: answersSchema.shape.language, topics: topicsSchema, motivation: motivationSchema, experience: experienceSchema, format: formatSchema, statuses: z.object({ topics: statusSchema, motivation: statusSchema, experience: statusSchema, format: statusSchema, wish: statusSchema, example: statusSchema, url: statusSchema }).strict() }).strict();
