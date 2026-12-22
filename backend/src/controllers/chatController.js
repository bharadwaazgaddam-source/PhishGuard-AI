import { z } from 'zod';
import { AppError } from '../middleware/errorHandler.js';

const historyItemSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z
    .string()
    .trim()
    .min(1, 'History message cannot be empty.')
    .max(1500, 'History message must not exceed 1500 characters.'),
});

const chatRequestSchema = z
  .object({
    message: z
      .string({ required_error: 'Message is required.' })
      .trim()
      .min(1, 'Message is required.')
      .max(1500, 'Message must not exceed 1500 characters.'),
    scanId: z.string().trim().min(1).max(64).optional().nullable(),
    history: z
      .array(historyItemSchema)
      .max(10, 'Conversation history must not exceed 10 turns.')
      .default([]),
  })
  .refine(
    (data) => {
      const historyBytes = data.history.reduce((sum, h) => sum + h.content.length, 0);
      return historyBytes + data.message.length <= 8000;
    },
    { message: 'Total conversation payload exceeds allowed size limit.' },
  );

export function createChatController({ chatService }) {
  async function explainScan(req, res, next) {
    try {
      const result = await chatService.explainScan({
        userId: req.user.id,
        scanId: req.params.id,
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }

  async function chat(req, res, next) {
    try {
      const parsed = chatRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        const details = parsed.error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        }));
        throw new AppError(400, 'VALIDATION_ERROR', 'Invalid chat request.', details);
      }

      const result = await chatService.chat({
        userId: req.user.id,
        message: parsed.data.message,
        scanId: parsed.data.scanId || null,
        history: parsed.data.history,
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }

  return {
    explainScan,
    chat,
  };
}
