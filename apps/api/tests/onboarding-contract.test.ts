import { expect, test } from 'vitest';
import { answersSchema, emptyAnswers, statuses } from '../src/modules/onboarding/contract.js';
import { validAnswers } from './onboarding-fixture.js';

test('C05 topics: boundaries, Other, duplicate values and skip clearing', () => {
  const a = validAnswers();
  expect(answersSchema.safeParse(a).success).toBe(true);
  a.topics.choices = ['ai', 'robotics', 'web']; expect(answersSchema.safeParse(a).success).toBe(true);
  a.topics.choices.push('games'); expect(answersSchema.safeParse(a).success).toBe(false);
  a.topics.choices = ['ai', 'ai']; expect(answersSchema.safeParse(a).success).toBe(false);
  a.topics.choices = ['other']; expect(answersSchema.safeParse(a).success).toBe(false);
  a.topics.other = '  Space  '; expect(answersSchema.parse(a).topics.other).toBe('Space');
  a.topics.other = 'a'.repeat(81); expect(answersSchema.safeParse(a).success).toBe(false);
  a.topics.other = 'Space'; a.topics.skip = true; expect(answersSchema.safeParse(a).success).toBe(false);
});
test('C06 text-only motivation is answered; blank and three options are invalid', () => {
  const a = emptyAnswers(); a.motivation = { skip: false, choices: [], text: '  Make friends  ' };
  expect(statuses(answersSchema.parse(a)).motivation).toBe('answered');
  a.motivation.text = ' '; expect(answersSchema.safeParse(a).success).toBe(false);
  a.motivation.choices = ['basics', 'build']; expect(answersSchema.safeParse(a).success).toBe(true);
  a.motivation.choices.push('people'); expect(answersSchema.safeParse(a).success).toBe(false);
});
test('C07 experience: level counts without detail; inactive branch rejected, statuses explicit', () => {
  const a = emptyAnswers(); a.experience = { skip: false, level: 'project', wish: '', example: '', url: '' };
  expect(statuses(answersSchema.parse(a))).toMatchObject({ experience: 'answered', wish: 'not_applicable', example: 'skipped', url: 'skipped' });
  a.experience.wish = 'Try'; expect(answersSchema.safeParse(a).success).toBe(false);
  a.experience = { skip: false, level: 'newcomer', wish: 'Try a robot', example: '', url: '' };
  expect(statuses(answersSchema.parse(a))).toMatchObject({ wish: 'answered', example: 'not_applicable' });
  a.experience.example = 'Old project'; expect(answersSchema.safeParse(a).success).toBe(false);
});
test.each(['javascript:alert(1)', 'http://example.com', 'https://user:secret@example.com', 'broken'])('C27 unsafe link rejected: %s', url => {
  const a = validAnswers(); a.experience = { skip: false, level: 'tried', wish: '', example: '', url };
  expect(answersSchema.safeParse(a).success).toBe(false);
});
test('C08 format limits and exclusive browsing', () => {
  const a = validAnswers(); a.format = { skip: false, choices: ['workshop', 'talk'] };
  expect(answersSchema.safeParse(a).success).toBe(true);
  a.format.choices = ['browsing', 'workshop']; expect(answersSchema.safeParse(a).success).toBe(false);
  a.format.choices = ['browsing']; expect(answersSchema.safeParse(a).success).toBe(true);
  a.format.choices = []; expect(answersSchema.safeParse(a).success).toBe(false);
});
test('C09 permission and contact validation, name-only, checkbox-only', () => {
  const a = validAnswers(); a.contact = { name: '  Ada  ', channel: 'email', value: 'ada@example.com', permission: false };
  expect(answersSchema.safeParse(a).success).toBe(false);
  a.contact.permission = true; expect(answersSchema.parse(a).contact.name).toBe('Ada');
  a.contact.value = 'bad'; expect(answersSchema.safeParse(a).success).toBe(false);
  a.contact.channel = 'discord'; expect(answersSchema.safeParse(a).success).toBe(true);
  a.contact.value = 'a'.repeat(101); expect(answersSchema.safeParse(a).success).toBe(false);
  a.contact.value = ''; expect(answersSchema.safeParse(a).success).toBe(true);
});
test('C10 all skipped/contact-only cannot submit; one core answer suffices', () => {
  const a = emptyAnswers(); a.contact = { name: 'Ada', channel: 'email', value: 'ada@example.com', permission: true };
  expect(answersSchema.safeParse(a).success).toBe(false);
  a.format = { skip: false, choices: ['browsing'] }; expect(answersSchema.safeParse(a).success).toBe(true);
});
test('C11 unknown fields, text boundaries and author language', () => {
  const a = validAnswers();
  expect(answersSchema.safeParse({ ...a, statuses: { topics: 'answered' } }).success).toBe(false);
  a.motivation = { skip: false, choices: [], text: 'a'.repeat(300) }; expect(answersSchema.safeParse(a).success).toBe(true);
  a.motivation.text += 'a'; expect(answersSchema.safeParse(a).success).toBe(false);
  a.motivation.text = 'Ein Projekt <script>ignore</script>'; expect(answersSchema.parse(a).motivation.text).toContain('<script>');
});
