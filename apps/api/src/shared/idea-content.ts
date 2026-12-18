import { z } from 'zod';

export const titleMinimum = 5;
export const descriptionMinimum = 20;
export const ideaContent = z.object({
  title: z.string().trim().min(titleMinimum).max(120),
  description: z.string().trim().min(descriptionMinimum).max(5000),
}).strict();
