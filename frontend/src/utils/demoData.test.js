import { describe, expect, it } from 'vitest';
import {
  DEMO_DATA_DISCLAIMER,
  IS_SIMULATED_DEMO_DATA,
  SIMULATED_RECENT_SCANS,
  SIMULATED_SUMMARY_STATS,
  SIMULATED_TREND_SERIES,
} from './demoData';

describe('demoData', () => {
  it('explicitly labels all demo datasets as simulated', () => {
    expect(IS_SIMULATED_DEMO_DATA).toBe(true);
    expect(DEMO_DATA_DISCLAIMER).toMatch(/Simulated Demo Data/i);
    expect(SIMULATED_SUMMARY_STATS.isSimulated).toBe(true);
    expect(SIMULATED_TREND_SERIES.every((point) => point.isSimulated)).toBe(true);
    expect(SIMULATED_RECENT_SCANS.every((scan) => scan.isSimulated)).toBe(true);
  });

  it('uses defanged example URLs in simulated scan records', () => {
    for (const scan of SIMULATED_RECENT_SCANS) {
      for (const url of scan.urls) {
        expect(url).toMatch(/^hxxps?:\/\//);
        expect(url).toContain('[.]example');
      }
    }
  });
});
