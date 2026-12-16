import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { SIMULATED_RECENT_SCANS, SIMULATED_SUMMARY_STATS } from '../utils/demoData';
import { normalizeVerdict, VERDICTS } from '../utils/verdictHelpers';

const DemoSessionContext = createContext(null);

export function DemoSessionProvider({ children }) {
  const [addedScans, setAddedScans] = useState([]);

  const addSimulatedScan = useCallback((scan) => {
    if (!scan) return;
    setAddedScans((prev) => [scan, ...prev]);
  }, []);

  const resetDemoScans = useCallback(() => {
    setAddedScans([]);
  }, []);

  const demoScans = useMemo(
    () => [...addedScans, ...SIMULATED_RECENT_SCANS],
    [addedScans],
  );

  const demoSummary = useMemo(() => {
    let phishingAdded = 0;
    let suspiciousAdded = 0;
    let safeAdded = 0;
    let addedScoreSum = 0;

    for (const scan of addedScans) {
      const v = normalizeVerdict(scan.verdict);
      if (v === VERDICTS.PHISHING) phishingAdded += 1;
      else if (v === VERDICTS.SUSPICIOUS) suspiciousAdded += 1;
      else if (v === VERDICTS.SAFE) safeAdded += 1;

      if (typeof scan.riskScore === 'number' && Number.isFinite(scan.riskScore)) {
        addedScoreSum += scan.riskScore;
      }
    }

    const totalScans = SIMULATED_SUMMARY_STATS.totalScans + addedScans.length;
    const baseSum =
      SIMULATED_SUMMARY_STATS.avgRiskScore * SIMULATED_SUMMARY_STATS.totalScans;
    const avgRiskScore =
      totalScans > 0 ? Math.round((baseSum + addedScoreSum) / totalScans) : 0;

    return {
      isSimulated: true,
      totalScans,
      phishingCount: SIMULATED_SUMMARY_STATS.phishingCount + phishingAdded,
      suspiciousCount: SIMULATED_SUMMARY_STATS.suspiciousCount + suspiciousAdded,
      safeCount: SIMULATED_SUMMARY_STATS.safeCount + safeAdded,
      avgRiskScore,
    };
  }, [addedScans]);

  const value = useMemo(
    () => ({
      demoScans,
      addedScansCount: addedScans.length,
      demoSummary,
      addSimulatedScan,
      resetDemoScans,
    }),
    [demoScans, addedScans.length, demoSummary, addSimulatedScan, resetDemoScans],
  );

  return (
    <DemoSessionContext.Provider value={value}>
      {children}
    </DemoSessionContext.Provider>
  );
}

export function useDemoSession() {
  const ctx = useContext(DemoSessionContext);
  if (!ctx) {
    throw new Error('useDemoSession must be used within a DemoSessionProvider');
  }
  return ctx;
}
