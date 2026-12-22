import { z } from 'zod';
import { AppError } from '../middleware/errorHandler.js';
import { SCAN_VERDICTS } from '../models/Scan.js';

const urlScanSchema = z.object({
  url: z
    .string({ required_error: 'URL is required.' })
    .trim()
    .min(1, 'URL is required.')
    .max(2048, 'URL must not exceed 2048 characters.'),
});

const textScanSchema = z.object({
  subject: z.string().trim().max(500).optional(),
  sender: z.string().trim().max(320).optional(),
  body: z
    .string({ required_error: 'Email body is required.' })
    .min(1, 'Email body is required.')
    .max(50000, 'Email body must not exceed 50000 characters.'),
  rawHeaders: z.string().max(50000).optional(),
});

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  verdict: z.enum(['ALL', ...SCAN_VERDICTS]).optional(),
  search: z.string().trim().max(120).optional(),
});

function parseOrThrow(schema, input) {
  const result = schema.safeParse(input);
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid request input.', details);
  }
  return result.data;
}

export function createScanController({ scanService }) {
  async function scanUrl(req, res, next) {
    try {
      const { url } = parseOrThrow(urlScanSchema, req.body);
      const scan = await scanService.scanUrl({ userId: req.user.id, url });
      res.status(201).json({ scan });
    } catch (err) {
      next(err);
    }
  }

  async function scanText(req, res, next) {
    try {
      const payload = parseOrThrow(textScanSchema, req.body);
      const scan = await scanService.scanText({
        userId: req.user.id,
        ...payload,
      });
      res.status(201).json({ scan });
    } catch (err) {
      next(err);
    }
  }

  async function scanEml(req, res, next) {
    try {
      if (!req.file || !Buffer.isBuffer(req.file.buffer) || req.file.buffer.length === 0) {
        throw new AppError(400, 'VALIDATION_ERROR', 'A non-empty .eml file is required.');
      }

      const filename = String(req.file.originalname || '').toLowerCase();
      const mimeType = String(req.file.mimetype || '').toLowerCase();
      const allowedMime =
        mimeType === 'message/rfc822' ||
        mimeType === 'application/octet-stream' ||
        mimeType === 'text/plain';

      if (!filename.endsWith('.eml') && !allowedMime) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          'Only .eml email files are supported.',
        );
      }

      const scan = await scanService.scanEml({
        userId: req.user.id,
        emlBuffer: req.file.buffer,
      });
      res.status(201).json({ scan });
    } catch (err) {
      next(err);
    }
  }

  async function listScans(req, res, next) {
    try {
      const query = parseOrThrow(listQuerySchema, req.query);
      const result = await scanService.listScans({
        userId: req.user.id,
        ...query,
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }

  async function getScan(req, res, next) {
    try {
      const scan = await scanService.getScan({
        userId: req.user.id,
        scanId: req.params.id,
      });
      res.status(200).json({ scan });
    } catch (err) {
      next(err);
    }
  }

  async function deleteScan(req, res, next) {
    try {
      const result = await scanService.deleteScan({
        userId: req.user.id,
        scanId: req.params.id,
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }

  return {
    scanUrl,
    scanText,
    scanEml,
    listScans,
    getScan,
    deleteScan,
  };
}
