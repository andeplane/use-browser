import { z } from 'zod';

export const SessionSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(80),
  description: z.string().max(255).default(''),
  pid: z.number().int().positive(),
  wsEndpoint: z.string().url(),
  userDataDir: z.string().min(1),
  screenshotsDir: z.string().min(1).optional(),
  createdAt: z.string().datetime(),
  status: z.enum(['active', 'inactive']),
});

export const SessionStoreSchema = z.object({
  version: z.literal(1),
  sessions: z.array(SessionSchema),
});

export type Session = z.infer<typeof SessionSchema>;
export type SessionStore = z.infer<typeof SessionStoreSchema>;
