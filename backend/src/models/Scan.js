import mongoose from 'mongoose';

export const SCAN_SOURCE_TYPES = Object.freeze(['url', 'text', 'eml']);
export const SCAN_VERDICTS = Object.freeze(['SAFE', 'SUSPICIOUS', 'PHISHING', 'UNKNOWN']);
export const AUTH_POSTURE_VALUES = Object.freeze([
  'pass',
  'fail',
  'softfail',
  'neutral',
  'none',
  'unavailable',
]);

const indicatorSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, maxlength: 100 },
    severity: { type: String, enum: ['info', 'low', 'medium', 'high'], required: true },
    title: { type: String, required: true, maxlength: 200 },
    detail: { type: String, maxlength: 500 },
  },
  { _id: false },
);

const urlAnalysisEntrySchema = new mongoose.Schema(
  {
    defangedUrl: { type: String, required: true, maxlength: 2048 },
    indicators: { type: [indicatorSchema], default: [] },
    mlAvailable: { type: Boolean, default: false },
    mlPrediction: {
      type: {
        predictedLabel: { type: String, enum: ['safe', 'phishing'] },
        confidence: { type: Number, min: 0, max: 1, default: null },
        modelVersion: { type: String, maxlength: 100 },
      },
      default: null,
      _id: false,
    },
  },
  { _id: false },
);

const attachmentMetaSchema = new mongoose.Schema(
  {
    filename: { type: String, required: true, maxlength: 255 },
    mimeType: { type: String, required: true, maxlength: 120 },
    sizeBytes: { type: Number, default: null },
  },
  { _id: false },
);

const scanSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    sourceType: {
      type: String,
      enum: SCAN_SOURCE_TYPES,
      required: true,
    },
    status: {
      type: String,
      enum: ['completed', 'partial', 'unavailable'],
      default: 'completed',
      required: true,
    },
    subject: {
      type: String,
      trim: true,
      maxlength: 200,
      default: null,
    },
    sender: {
      type: String,
      trim: true,
      maxlength: 200,
      default: null,
    },
    verdict: {
      type: String,
      enum: SCAN_VERDICTS,
      default: 'UNKNOWN',
      required: true,
    },
    riskScore: {
      type: Number,
      min: 0,
      max: 100,
      default: null,
    },
    confidence: {
      type: Number,
      min: 0,
      max: 1,
      default: null,
    },
    mlAvailable: {
      type: Boolean,
      default: false,
    },
    mlModelVersion: {
      type: String,
      maxlength: 100,
      default: null,
    },
    urls: {
      type: [String],
      default: [],
    },
    parsedUrl: {
      type: {
        defanged: String,
        hostname: String,
        protocol: String,
        pathname: String,
        isIpHost: Boolean,
        hasPunycode: Boolean,
      },
      default: null,
      _id: false,
    },
    urlAnalyses: {
      type: [urlAnalysisEntrySchema],
      default: [],
    },
    totalUrlsDetected: {
      type: Number,
      min: 0,
      default: 0,
    },
    authPosture: {
      spf: { type: String, enum: AUTH_POSTURE_VALUES, default: 'unavailable' },
      dkim: { type: String, enum: AUTH_POSTURE_VALUES, default: 'unavailable' },
      dmarc: { type: String, enum: AUTH_POSTURE_VALUES, default: 'unavailable' },
    },
    indicators: {
      type: [indicatorSchema],
      default: [],
    },
    attachments: {
      type: [attachmentMetaSchema],
      default: [],
    },
    summary: {
      type: String,
      maxlength: 500,
      default: null,
    },
    aiExplanation: {
      type: {
        summary: { type: String, maxlength: 2000 },
        keyFactors: { type: [String], default: [] },
        authPostureNote: { type: String, maxlength: 1000, default: null },
        recommendations: { type: [String], default: [] },
        model: { type: String, maxlength: 100 },
        generatedAt: { type: Date },
      },
      default: null,
      _id: false,
    },
    schemaVersion: {
      type: Number,
      default: 1,
    },
  },
  {
    timestamps: true,
  },
);

scanSchema.index({ userId: 1, createdAt: -1 });
scanSchema.index({ userId: 1, verdict: 1, createdAt: -1 });
scanSchema.index({ userId: 1, sourceType: 1 });

export function toSafeScan(doc) {
  if (!doc) return null;
  return {
    id: String(doc.id || doc._id),
    isSimulated: false,
    sourceType: doc.sourceType,
    status: doc.status,
    subject: doc.subject ?? null,
    sender: doc.sender ?? null,
    verdict: doc.verdict,
    riskScore: doc.riskScore ?? null,
    confidence: doc.confidence ?? null,
    mlAvailable: Boolean(doc.mlAvailable),
    mlModelVersion: doc.mlModelVersion ?? null,
    urls: Array.isArray(doc.urls) ? doc.urls : [],
    parsedUrl: doc.parsedUrl ?? null,
    urlAnalyses: Array.isArray(doc.urlAnalyses) ? doc.urlAnalyses : [],
    totalUrlsDetected: doc.totalUrlsDetected ?? 0,
    authPosture: doc.authPosture || {
      spf: 'unavailable',
      dkim: 'unavailable',
      dmarc: 'unavailable',
    },
    indicators: Array.isArray(doc.indicators) ? doc.indicators : [],
    attachments: Array.isArray(doc.attachments) ? doc.attachments : [],
    summary: doc.summary ?? null,
    aiExplanation: doc.aiExplanation?.summary
      ? {
          summary: doc.aiExplanation.summary,
          keyFactors: Array.isArray(doc.aiExplanation.keyFactors)
            ? doc.aiExplanation.keyFactors
            : [],
          authPostureNote: doc.aiExplanation.authPostureNote ?? null,
          recommendations: Array.isArray(doc.aiExplanation.recommendations)
            ? doc.aiExplanation.recommendations
            : [],
          model: doc.aiExplanation.model ?? null,
          generatedAt: doc.aiExplanation.generatedAt
            ? new Date(doc.aiExplanation.generatedAt).toISOString()
            : null,
        }
      : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
  };
}

const Scan = mongoose.models.Scan || mongoose.model('Scan', scanSchema);

export default Scan;
