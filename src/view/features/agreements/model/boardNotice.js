import { AGREEMENT_GROUPS } from '../../../../shared/navigation.js';
import { calculateBidAmount } from '../../../../shared/agreements/calculations/bidAmount.js';
import { resolveLhQualificationCriteria, resolveLhQualificationDenominator } from '../../../../shared/agreements/calculations/lhQualification.js';
import { usesPpsCriteria } from '../../../../shared/agreements/ownerCriteria.js';
import { usesBidAmountLimit } from '../../../../shared/agreements/templateConfigs.web.js';

export const LH_SIMPLE_PERFORMANCE_COEFFICIENT = 3;

export const LH_UNDER_50_KEY = 'lh-under50';
export const LH_50_TO_100_KEY = 'lh-50to100';
export const LH_100_TO_300_KEY = 'lh-100to300';
const LH_UNDER_50_SHARE_KEY = 'lh-under50-share';
const LH_50_TO_100_SHARE_KEY = 'lh-50to100-share';
const PPS_UNDER_50_KEY = 'pps-under50';
const PPS_50_TO_100_KEY = 'pps-50to100';
export const MOIS_UNDER_30_KEY = 'mois-under30';
export const MOIS_30_TO_50_KEY = 'mois-30to50';
export const MOIS_50_TO_100_KEY = 'mois-50to100';
export const KRAIL_UNDER_50_KEY = 'krail-under50';
export const KRAIL_50_TO_100_KEY = 'krail-50to100';
export const EX_UNDER_50_KEY = 'ex-under50';
export const EX_50_TO_100_KEY = 'ex-50to100';
export const KOREAN_UNIT = 100000000;

export const INDUSTRY_OPTIONS = ['전기', '통신', '소방'];
export const industryToFileType = (label) => {
  const normalized = String(label || '').trim();
  if (normalized === '전기') return 'eung';
  if (normalized === '통신') return 'tongsin';
  if (normalized === '소방') return 'sobang';
  return '';
};

export const isLhSplitRange = (rangeKey) => (
  String(rangeKey || '').toLowerCase() === LH_UNDER_50_SHARE_KEY
  || String(rangeKey || '').toLowerCase() === LH_50_TO_100_SHARE_KEY
);

export const normalizeLhRangeKey = (rangeKey) => {
  const normalized = String(rangeKey || '').toLowerCase();
  if (normalized === LH_UNDER_50_SHARE_KEY) return LH_UNDER_50_KEY;
  if (normalized === LH_50_TO_100_SHARE_KEY) return LH_50_TO_100_KEY;
  return normalized;
};

export const parseBidDeadlineParts = (value) => {
  if (!value) {
    return { date: '', period: 'AM', hour: '', minute: '' };
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return { date: '', period: 'AM', hour: '', minute: '' };
  }
  const pad = (num) => String(num).padStart(2, '0');
  const hour24 = parsed.getHours();
  const minute = parsed.getMinutes();
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 || 12;
  const date = `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}`;
  return { date, period, hour: pad(hour12), minute: pad(minute) };
};

export const buildBidDeadline = (date, period, hour, minute) => {
  if (!date) return '';
  if (hour === '' || minute === '') return '';
  const hourNum = Number(hour);
  const minuteNum = Number(minute);
  if (!Number.isFinite(hourNum) || !Number.isFinite(minuteNum)) return null;
  if (hourNum < 1 || hourNum > 12 || minuteNum < 0 || minuteNum > 59) return null;
  const hour24 = period === 'PM'
    ? (hourNum % 12) + 12
    : (hourNum % 12);
  const pad = (num) => String(num).padStart(2, '0');
  return `${date}T${pad(hour24)}:${pad(minuteNum)}`;
};

export const toNumber = (value) => {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  const normalized = String(value)
    .replace(/[,\s]/g, '')
    .trim();
  const match = normalized.match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) ? parsed : null;
};

export const formatPlainAmount = (value) => {
  const number = toNumber(value);
  if (number === null) return '';
  const rounded = Math.round(number);
  return Number.isFinite(rounded) ? String(rounded) : String(number);
};

const parsePercentValue = (value) => {
  const number = toNumber(value);
  if (number === null) return NaN;
  return number / 100;
};

export const parseAmountValue = (value) => {
  const parsed = toNumber(value);
  return parsed === null ? null : parsed;
};

const normalizeAmountToken = (value) => String(value ?? '').replace(/[,\s]/g, '');

export const agreementGroupsForBoard = AGREEMENT_GROUPS.map((group) => {
  if (String(group.ownerId || '').toUpperCase() !== 'LH') return group;
  const baseItems = Array.isArray(group.items) ? group.items : [];
  const withSplit = [];
  baseItems.forEach((item) => {
    withSplit.push(item);
    if (item.key === LH_UNDER_50_KEY) {
      withSplit.push({
        ...item,
        key: LH_UNDER_50_SHARE_KEY,
        label: '50억 미만 - 분담이행방식',
        rangeLabel: '50억 미만',
      });
    }
    if (item.key === LH_50_TO_100_KEY) {
      withSplit.push({
        ...item,
        key: LH_50_TO_100_SHARE_KEY,
        label: '50억~100억 - 분담이행방식',
        rangeLabel: '50억~100억',
      });
    }
  });
  return {
    ...group,
    items: withSplit,
  };
});

export function resolvePpsRanges(ownerKeyUpper, rangeKey) {
  const isPpsCriteriaOwner = usesPpsCriteria(ownerKeyUpper);
  return {
    isPpsUnder50: isPpsCriteriaOwner && [PPS_UNDER_50_KEY, 'kgas-under50'].includes(rangeKey),
    isPps50To100: isPpsCriteriaOwner && [PPS_50_TO_100_KEY, 'kgas-50to100'].includes(rangeKey),
  };
}

export function resolveNoticeBidDefaults(ownerKeyUpper, rangeKey) {
  if (!usesBidAmountLimit(ownerKeyUpper, rangeKey)) return null;
  const { isPpsUnder50, isPps50To100 } = resolvePpsRanges(ownerKeyUpper, rangeKey);
  if (isPpsUnder50 || isPps50To100 || (ownerKeyUpper === 'MOIS' && rangeKey === MOIS_30_TO_50_KEY)) {
    return { bidRate: '88.745', adjustmentRate: '101.6', baseMultiplier: 1.1 };
  }
  if (ownerKeyUpper === 'MOIS' && rangeKey === MOIS_50_TO_100_KEY) {
    return { bidRate: '87.495', adjustmentRate: '101.6', baseMultiplier: 1.1 };
  }
  return null;
}

export function resolveNoticeBaseAmount({ estimatedAmount, baseAmount, baseMultiplier, lastAuto, baseTouched }) {
  const estimated = parseAmountValue(estimatedAmount);
  const autoFormatted = formatPlainAmount(estimated > 0 ? Math.round(estimated * baseMultiplier) : 0);
  const current = normalizeAmountToken(baseAmount);
  const auto = normalizeAmountToken(autoFormatted);
  const canUpdate = !baseTouched && (!current || current === normalizeAmountToken(lastAuto));
  return { autoFormatted, value: canUpdate && current !== auto ? autoFormatted : baseAmount };
}

export function calculateNoticeBidAmount({ ownerId, selectedRangeKey, baseAmount, bidRate, adjustmentRate, aValue, netCostAmount }) {
  return calculateBidAmount({
    ownerId,
    rangeKey: selectedRangeKey,
    baseAmount: parseAmountValue(baseAmount),
    bidRate: parsePercentValue(bidRate),
    adjustmentRate: parsePercentValue(adjustmentRate),
    aValue: parseAmountValue(aValue),
    useAValue: String(aValue || '').trim() !== '',
    netCostAmount: parseAmountValue(netCostAmount),
  });
}

export function resolvePerfectPerformance({ ownerKeyUpper, selectedRangeKey, estimatedAmount, baseAmount, fileType }) {
  const { isPpsUnder50, isPps50To100 } = resolvePpsRanges(ownerKeyUpper, selectedRangeKey);
  const rangeKey = ownerKeyUpper === 'LH'
    ? normalizeLhRangeKey(selectedRangeKey)
    : String(selectedRangeKey || '').toLowerCase();
  const estimated = parseAmountValue(estimatedAmount) || 0;
  const base = parseAmountValue(baseAmount) || 0;

  if (isPpsUnder50) {
    return base > 0
      ? { perfectPerformanceAmount: base, perfectPerformanceBasis: '기초금액 × 1배' }
      : { perfectPerformanceAmount: 0, perfectPerformanceBasis: '' };
  }
  if (isPps50To100) {
    return base > 0
      ? { perfectPerformanceAmount: base * 2, perfectPerformanceBasis: '기초금액 × 2배' }
      : { perfectPerformanceAmount: 0, perfectPerformanceBasis: '' };
  }

  if (ownerKeyUpper === 'MOIS') {
    if (rangeKey === 'mois-under30' || rangeKey === 'mois-30to50') {
      return estimated > 0
        ? { perfectPerformanceAmount: Math.round(estimated * 0.8), perfectPerformanceBasis: '추정가격 × 80%' }
        : { perfectPerformanceAmount: 0, perfectPerformanceBasis: '' };
    }
    if (rangeKey === 'mois-50to100') {
      return estimated > 0
        ? { perfectPerformanceAmount: Math.round(estimated * 1.7), perfectPerformanceBasis: '추정가격 × 1.7배' }
        : { perfectPerformanceAmount: 0, perfectPerformanceBasis: '' };
    }
  }

  if (ownerKeyUpper === 'LH') {
    if (rangeKey === LH_UNDER_50_KEY || rangeKey === LH_50_TO_100_KEY) {
      const normalizedType = String(fileType || '').toLowerCase();
      return resolveLhQualificationDenominator(base, resolveLhQualificationCriteria({ rangeId: rangeKey, fileType: ['eung', 'tongsin', 'sobang'].includes(normalizedType) ? normalizedType : 'eung' }));
    }
    if (rangeKey === LH_100_TO_300_KEY) {
      const multiplier = LH_SIMPLE_PERFORMANCE_COEFFICIENT;
      return base > 0
        ? { perfectPerformanceAmount: base * multiplier, perfectPerformanceBasis: `기초금액 × ${multiplier}배` }
        : { perfectPerformanceAmount: 0, perfectPerformanceBasis: '' };
    }
  }

  if (ownerKeyUpper === 'KRAIL' && rangeKey === KRAIL_UNDER_50_KEY) {
    if (base <= 0) return { perfectPerformanceAmount: 0, perfectPerformanceBasis: '' };
    const normalizedType = String(fileType || '').toLowerCase();
    if (normalizedType === 'sobang') {
      const threshold = 30 * KOREAN_UNIT;
      const estimatedValue = parseAmountValue(estimatedAmount) || 0;
      const multiplier = estimatedValue >= threshold ? 3 : 2;
      return { perfectPerformanceAmount: base * multiplier, perfectPerformanceBasis: `기초금액 × ${multiplier}배` };
    }
    return { perfectPerformanceAmount: base, perfectPerformanceBasis: '기초금액 × 1배' };
  }

  if (ownerKeyUpper === 'KRAIL' && rangeKey === KRAIL_50_TO_100_KEY) {
    if (base <= 0) return { perfectPerformanceAmount: 0, perfectPerformanceBasis: '' };
    const normalizedType = String(fileType || '').toLowerCase();
    if (normalizedType === 'sobang') {
      return {
        perfectPerformanceAmount: 50 * KOREAN_UNIT * 3,
        perfectPerformanceBasis: '설계금액 50억 간주 × 3배',
      };
    }
    return { perfectPerformanceAmount: base * 2, perfectPerformanceBasis: '기초금액 × 2배' };
  }

  if (ownerKeyUpper === 'EX') {
    if (rangeKey === EX_UNDER_50_KEY) {
      return base > 0
        ? { perfectPerformanceAmount: base, perfectPerformanceBasis: '기초금액 × 1배' }
        : { perfectPerformanceAmount: 0, perfectPerformanceBasis: '' };
    }
    if (rangeKey === EX_50_TO_100_KEY) {
      return base > 0
        ? { perfectPerformanceAmount: base * 2, perfectPerformanceBasis: '기초금액 × 2배' }
        : { perfectPerformanceAmount: 0, perfectPerformanceBasis: '' };
    }
  }

  return { perfectPerformanceAmount: 0, perfectPerformanceBasis: '' };
}
