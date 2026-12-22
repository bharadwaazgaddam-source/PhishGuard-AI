import mongoose from 'mongoose';
import { AppError } from '../middleware/errorHandler.js';
import Scan, { AUTH_POSTURE_VALUES, toSafeScan } from '../models/Scan.js';

const MAX_URL_ITEMS = 5;

function refangBasic(rawUrl) {
  return String(rawUrl || '')
    .trim()
    .replace(/^hxxps:\/\//i, 'https://')
    .replace(/^hxxp:\/\//i, 'http://')
    .replace(/\[\.\]/g, '.')
    .replace(/\(\.\)/g, '.');
}

/**
 * Strip URL username/password, redact query parameter values, remove fragments,
 * and defang scheme + hostname dots before persisting or returning.
 */
export function sanitizeAndDefangUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return '';
  }
  const refanged = refangBasic(rawUrl);
  const withScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(refanged)
    ? refanged
    : `http://${refanged}`;

  try {
    const parsed = new URL(withScheme);
    const scheme = parsed.protocol === 'https:' ? 'hxxps:' : 'hxxp:';
    const host = parsed.hostname.toLowerCase().replace(/\./g, '[.]');
    const portPart = parsed.port ? `:${parsed.port}` : '';

    const keys = [];
    for (const key of parsed.searchParams.keys()) {
      if (!keys.includes(key)) {
        keys.push(key);
      }
    }
    const queryPart =
      keys.length > 0
        ? `?${keys.map((k) => `${encodeURIComponent(k)}=[REDACTED]`).join('&')}`
        : '';

    return `${scheme}//${host}${portPart}${parsed.pathname || '/'}${queryPart}`;
  } catch {
    // Conservative fallback for malformed URL-like strings:
    // strip fragment, strip authority userinfo (user:pass@), redact query values, and defang.
    const withoutFragment = refanged.replace(/#.*$/, '');
    const qIdx = withoutFragment.indexOf('?');
    const beforeQuery = qIdx === -1 ? withoutFragment : withoutFragment.slice(0, qIdx);
    const rawQuery = qIdx === -1 ? '' : withoutFragment.slice(qIdx + 1);

    const schemeMatch = beforeQuery.match(/^([a-zA-Z][a-zA-Z0-9+.-]*:\/\/)?(.*)$/);
    const rawScheme = (schemeMatch?.[1] || '').toLowerCase();
    const rest = schemeMatch?.[2] || '';

    const slashIdx = rest.indexOf('/');
    const authority = slashIdx === -1 ? rest : rest.slice(0, slashIdx);
    const pathPart = slashIdx === -1 ? '' : rest.slice(slashIdx);

    const atIdx = authority.lastIndexOf('@');
    const safeAuthority = atIdx === -1 ? authority : authority.slice(atIdx + 1);

    let safeQuery = '';
    if (rawQuery) {
      const redactedPairs = rawQuery
        .split('&')
        .map((pair) => {
          const eqIdx = pair.indexOf('=');
          const key = (eqIdx === -1 ? pair : pair.slice(0, eqIdx)).trim();
          return key ? `${encodeURIComponent(key)}=[REDACTED]` : null;
        })
        .filter(Boolean);
      if (redactedPairs.length > 0) {
        safeQuery = `?${redactedPairs.join('&')}`;
      }
    }

    const safeScheme = rawScheme === 'https://' ? 'hxxps://' : 'hxxp://';
    const safeHost = safeAuthority.toLowerCase().replace(/\./g, '[.]');
    return `${safeScheme}${safeHost}${pathPart}${safeQuery}`;
  }
}

function mapIndicators(rawIndicators = []) {
  if (!Array.isArray(rawIndicators)) return [];
  return rawIndicators.slice(0, 25).map((ind) => ({
    id: String(ind.id || 'indicator').slice(0, 100),
    severity: ['info', 'low', 'medium', 'high'].includes(ind.severity)
      ? ind.severity
      : 'info',
    title: String(ind.title || 'Signal').slice(0, 200),
    detail: ind.explanation ? String(ind.explanation).slice(0, 500) : null,
  }));
}

function normalizeAuthPosture(authAnalysis) {
  const meta = authAnalysis?.metadata || {};
  const pick = (val) => (AUTH_POSTURE_VALUES.includes(val) ? val : 'unavailable');
  return {
    spf: pick(meta.spf),
    dkim: pick(meta.dkim),
    dmarc: pick(meta.dmarc),
  };
}

function mapUrlVerdict(mlAvailable, mlPrediction) {
  if (!mlAvailable || !mlPrediction) {
    return {
      verdict: 'UNKNOWN',
      riskScore: null,
      confidence: null,
      mlModelVersion: null,
    };
  }

  const label = String(mlPrediction.predicted_label || '').toLowerCase();
  const verdict =
    label === 'phishing' ? 'PHISHING' : label === 'safe' ? 'SAFE' : 'UNKNOWN';

  const phishingProb = mlPrediction.class_probabilities?.phishing;
  const riskScore =
    typeof phishingProb === 'number' && Number.isFinite(phishingProb)
      ? Math.max(0, Math.min(100, Math.round(phishingProb * 100)))
      : null;

  const confidence =
    typeof mlPrediction.confidence === 'number' &&
    Number.isFinite(mlPrediction.confidence)
      ? mlPrediction.confidence
      : null;

  return {
    verdict,
    riskScore,
    confidence,
    mlModelVersion: mlPrediction.model_version || null,
  };
}

function mapUrlAnalysisEntries(urlAnalyses = []) {
  if (!Array.isArray(urlAnalyses)) return [];
  return urlAnalyses.slice(0, MAX_URL_ITEMS).map((entry) => {
    const defanged = sanitizeAndDefangUrl(
      entry.defanged_url || entry.url_analysis?.metadata?.defanged_url || '',
    );
    const pred = entry.ml_prediction;
    return {
      defangedUrl: defanged,
      indicators: mapIndicators(entry.url_analysis?.risk_indicators),
      mlAvailable: Boolean(entry.ml_available),
      mlPrediction: pred
        ? {
            predictedLabel: pred.predicted_label,
            confidence: pred.confidence ?? null,
            modelVersion: pred.model_version ?? null,
          }
        : null,
    };
  });
}

function createDefaultScanRepository() {
  return {
    async create(payload) {
      try {
        return await Scan.create(payload);
      } catch (err) {
        if (err?.name === 'ValidationError') {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid scan record.');
        }
        throw new AppError(
          503,
          'DATABASE_UNAVAILABLE',
          'Unable to persist scan record to database.',
        );
      }
    },
    async findPaginated({ userId, page, limit, verdict, search }) {
      const filter = { userId };
      if (verdict && verdict !== 'ALL') {
        filter.verdict = verdict;
      }
      if (search) {
        const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(escaped, 'i');
        filter.$or = [{ subject: regex }, { sender: regex }, { urls: regex }];
      }

      try {
        const skip = (page - 1) * limit;
        const [items, total] = await Promise.all([
          Scan.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
          Scan.countDocuments(filter),
        ]);
        return { items, total };
      } catch {
        throw new AppError(
          503,
          'DATABASE_UNAVAILABLE',
          'Unable to retrieve scan history from database.',
        );
      }
    },
    async findByIdForUser(scanId, userId) {
      if (!mongoose.Types.ObjectId.isValid(scanId)) {
        return null;
      }
      try {
        return await Scan.findOne({ _id: scanId, userId });
      } catch {
        throw new AppError(
          503,
          'DATABASE_UNAVAILABLE',
          'Unable to retrieve scan record from database.',
        );
      }
    },
    async deleteByIdForUser(scanId, userId) {
      if (!mongoose.Types.ObjectId.isValid(scanId)) {
        return null;
      }
      try {
        return await Scan.findOneAndDelete({ _id: scanId, userId });
      } catch {
        throw new AppError(
          503,
          'DATABASE_UNAVAILABLE',
          'Unable to delete scan record from database.',
        );
      }
    },
    async saveAiExplanation(scanId, userId, aiExplanation) {
      if (!mongoose.Types.ObjectId.isValid(scanId)) {
        return null;
      }
      try {
        return await Scan.findOneAndUpdate(
          { _id: scanId, userId },
          { $set: { aiExplanation } },
          { new: true },
        );
      } catch {
        throw new AppError(
          503,
          'DATABASE_UNAVAILABLE',
          'Unable to persist AI explanation to database.',
        );
      }
    },
  };
}

export function createScanService({
  mlClient,
  scanRepository = createDefaultScanRepository(),
}) {
  async function scanUrl({ userId, url }) {
    const analysis = await mlClient.analyzeUrl(url);
    if (analysis.status === 'invalid' || analysis.url_analysis?.status === 'invalid') {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        analysis.url_analysis?.metadata?.error || 'Invalid URL format.',
      );
    }

    const meta = analysis.url_analysis?.metadata || {};
    const safeUrl = sanitizeAndDefangUrl(meta.defanged_url || url);
    const mlOutcome = mapUrlVerdict(analysis.ml_available, analysis.ml_prediction);

    const record = await scanRepository.create({
      userId,
      sourceType: 'url',
      status: analysis.ml_available ? 'completed' : 'partial',
      subject: `URL Inspection: ${meta.hostname || 'target'}`,
      sender: null,
      verdict: mlOutcome.verdict,
      riskScore: mlOutcome.riskScore,
      confidence: mlOutcome.confidence,
      mlAvailable: Boolean(analysis.ml_available),
      mlModelVersion: mlOutcome.mlModelVersion,
      urls: safeUrl ? [safeUrl] : [],
      parsedUrl: {
        defanged: safeUrl,
        hostname: meta.hostname || '',
        protocol: meta.scheme ? `${meta.scheme}:` : '',
        pathname: meta.path || '/',
        isIpHost: Boolean(meta.is_ip_host),
        hasPunycode: Boolean(meta.has_punycode),
      },
      authPosture: { spf: 'unavailable', dkim: 'unavailable', dmarc: 'unavailable' },
      indicators: mapIndicators(analysis.url_analysis?.risk_indicators),
      summary: analysis.url_analysis?.summary || null,
    });

    return toSafeScan(record);
  }

  async function scanText({ userId, subject, sender, body, rawHeaders }) {
    const analysis = await mlClient.analyzeText({ subject, sender, body, rawHeaders });
    const urlEntries = mapUrlAnalysisEntries(analysis.url_analyses);
    const safeUrls = urlEntries.map((u) => u.defangedUrl).filter(Boolean);

    const record = await scanRepository.create({
      userId,
      sourceType: 'text',
      status: 'completed',
      subject: subject ? subject.trim().slice(0, 200) : 'Email Text Inspection',
      sender: sender ? sender.trim().slice(0, 200) : null,
      verdict: 'UNKNOWN',
      riskScore: null,
      confidence: null,
      mlAvailable: Boolean(analysis.ml_available),
      mlModelVersion: null,
      urls: safeUrls,
      urlAnalyses: urlEntries,
      totalUrlsDetected: analysis.total_urls_detected ?? safeUrls.length,
      authPosture: normalizeAuthPosture(analysis.auth_analysis),
      indicators: mapIndicators(analysis.auth_analysis?.risk_indicators),
      summary: analysis.auth_analysis?.summary || null,
    });

    return toSafeScan(record);
  }

  async function scanEml({ userId, emlBuffer }) {
    const analysis = await mlClient.analyzeEml(emlBuffer);
    const mimeMeta = analysis.mime_analysis?.metadata || {};
    const urlEntries = mapUrlAnalysisEntries(analysis.url_analyses);
    const safeUrls = urlEntries.map((u) => u.defangedUrl).filter(Boolean);

    const combinedIndicators = [
      ...mapIndicators(analysis.mime_analysis?.risk_indicators),
      ...mapIndicators(analysis.auth_analysis?.risk_indicators),
    ].slice(0, 25);

    const attachments = Array.isArray(mimeMeta.attachments)
      ? mimeMeta.attachments.slice(0, 20).map((att) => ({
          filename: String(att.filename || 'attachment').slice(0, 255),
          mimeType: String(att.mime_type || 'application/octet-stream').slice(0, 120),
          sizeBytes: typeof att.size_bytes === 'number' ? att.size_bytes : null,
        }))
      : [];

    const record = await scanRepository.create({
      userId,
      sourceType: 'eml',
      status: 'completed',
      subject: mimeMeta.subject ? String(mimeMeta.subject).slice(0, 200) : 'EML File Inspection',
      sender: mimeMeta.sender ? String(mimeMeta.sender).slice(0, 200) : null,
      verdict: 'UNKNOWN',
      riskScore: null,
      confidence: null,
      mlAvailable: Boolean(analysis.ml_available),
      mlModelVersion: null,
      urls: safeUrls,
      urlAnalyses: urlEntries,
      totalUrlsDetected: analysis.total_urls_detected ?? safeUrls.length,
      authPosture: normalizeAuthPosture(analysis.auth_analysis),
      indicators: combinedIndicators,
      attachments,
      summary: analysis.mime_analysis?.summary || null,
    });

    return toSafeScan(record);
  }

  async function listScans({ userId, page = 1, limit = 10, verdict, search }) {
    const { items, total } = await scanRepository.findPaginated({
      userId,
      page,
      limit,
      verdict,
      search,
    });

    return {
      scans: items.map(toSafeScan),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async function getScan({ userId, scanId }) {
    const found = await scanRepository.findByIdForUser(scanId, userId);
    if (!found) {
      throw new AppError(404, 'SCAN_NOT_FOUND', 'Scan record not found.');
    }
    return toSafeScan(found);
  }

  async function deleteScan({ userId, scanId }) {
    const deleted = await scanRepository.deleteByIdForUser(scanId, userId);
    if (!deleted) {
      throw new AppError(404, 'SCAN_NOT_FOUND', 'Scan record not found.');
    }
    return { message: 'Scan deleted successfully.' };
  }

  return {
    scanUrl,
    scanText,
    scanEml,
    listScans,
    getScan,
    deleteScan,
    getScanRepository: () => scanRepository,
  };
}
