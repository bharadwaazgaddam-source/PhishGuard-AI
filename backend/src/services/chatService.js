import { AppError } from '../middleware/errorHandler.js';
import { toSafeScan } from '../models/Scan.js';

export const AI_EXPLANATION_DISCLAIMER =
  'AI-generated interpretation of observed scan evidence. Deterministic verdict, risk score, and authentication posture remain unchanged.';

export const AI_CHAT_DISCLAIMER =
  'AI-generated cybersecurity guidance. Does not alter scan verdicts or perform live threat lookups.';

export function createChatService({ geminiService, scanRepository }) {
  async function explainScan({ userId, scanId }) {
    const scanDoc = await scanRepository.findByIdForUser(scanId, userId);
    if (!scanDoc) {
      throw new AppError(404, 'SCAN_NOT_FOUND', 'Scan record not found.');
    }

    const safeScan = toSafeScan(scanDoc);
    const explanation = await geminiService.explainScan(safeScan);

    // Persist only the isolated aiExplanation subdocument if repository supports it
    if (typeof scanRepository.saveAiExplanation === 'function') {
      await scanRepository.saveAiExplanation(scanId, userId, {
        summary: explanation.summary,
        keyFactors: explanation.keyFactors,
        authPostureNote: explanation.authPostureNote,
        recommendations: explanation.recommendations,
        model: explanation.model,
        generatedAt: new Date(explanation.generatedAt),
      });
    }

    return {
      scanId: safeScan.id,
      verdict: safeScan.verdict,
      isAiGenerated: true,
      disclaimer: AI_EXPLANATION_DISCLAIMER,
      explanation,
    };
  }

  async function chat({ userId, message, scanId = null, history = [] }) {
    let safeScan = null;
    if (scanId) {
      const scanDoc = await scanRepository.findByIdForUser(scanId, userId);
      if (!scanDoc) {
        throw new AppError(404, 'SCAN_NOT_FOUND', 'Scan record not found.');
      }
      safeScan = toSafeScan(scanDoc);
    }

    const result = await geminiService.chat({
      message,
      history,
      scan: safeScan,
    });

    return {
      reply: result.reply,
      isAiGenerated: true,
      scanContextUsed: Boolean(safeScan),
      scanId: safeScan ? safeScan.id : null,
      disclaimer: AI_CHAT_DISCLAIMER,
      model: result.model,
    };
  }

  return {
    explainScan,
    chat,
  };
}
