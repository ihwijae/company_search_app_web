import agreementBoardClient from '../../../../shared/agreementBoardClient.js';
import {
  buildBoardParticipants,
  buildDutyRegionSet,
  isSplitAssignmentSlot,
  resolveBoardGroupSize,
  resolveBoardParticipantLimit,
} from '../../../../shared/agreements/boardParticipants.js';
import { buildBoardSmsItems, groupBoardSmsMessages } from '../../../../shared/agreements/boardSms.js';
import { isLhSplitRange } from '../model/boardNotice.js';

export async function generateAgreementBatchSms(selectedItems, signal) {
  const boards = [];
  const warnings = [];

  for (const { path, meta = {} } of selectedItems) {
    signal?.throwIfAborted();
    const noticeLabel = [meta.noticeNo, meta.noticeTitle].filter(Boolean).join(' ') || path;
    try {
      const result = await agreementBoardClient.load(path, { savedAt: meta.savedAt, signal });
      if (!result?.success || !result.data) throw new Error('저장된 협정을 불러오지 못했습니다.');
      const snapshot = result.data;
      const owner = String(snapshot.ownerId || meta.ownerId || '').trim();
      const noticeNo = String(snapshot.noticeNo || meta.noticeNo || '').trim();
      const title = String(snapshot.noticeTitle || meta.noticeTitle || '').trim();
      if (!noticeNo && !title) {
        warnings.push(`${noticeLabel} — 공고번호와 공고명이 비어 있습니다.`);
        continue;
      }
      const { participantMap } = buildBoardParticipants({
        candidates: Array.isArray(snapshot.candidates) ? snapshot.candidates : [],
        pinned: Array.isArray(snapshot.pinned) ? snapshot.pinned : [],
        excluded: Array.isArray(snapshot.excluded) ? snapshot.excluded : [],
        alwaysInclude: snapshot.alwaysInclude,
        dutyRegionSet: buildDutyRegionSet(snapshot.dutyRegions),
      });
      const isLhSplitMode = owner.toUpperCase() === 'LH' && isLhSplitRange(snapshot.rangeId || meta.rangeId);
      const groupSize = resolveBoardGroupSize(snapshot.groupSize);
      const participantLimit = resolveBoardParticipantLimit(snapshot.participantLimit, groupSize);
      const { items, skippedAssignments } = buildBoardSmsItems({
        groupAssignments: Array.isArray(snapshot.groupAssignments) ? snapshot.groupAssignments : [],
        groupShares: snapshot.groupShares || [],
        groupContractShares: snapshot.groupContractShares,
        groupApprovals: snapshot.groupApprovals || [],
        participantMap,
        owner,
        noticeNo,
        title,
        splitIndustryLabel: snapshot.splitIndustryLabel,
        isSplitAssignedSlot: (slotIndex) => isSplitAssignmentSlot(slotIndex, isLhSplitMode, participantLimit),
        requireResolvedAssignments: true,
      });
      if (skippedAssignments) {
        warnings.push(`${noticeLabel} — 업체 정보를 확인할 수 없는 조합 ${skippedAssignments}개를 제외했습니다.`);
      }
      if (items.length) {
        boards.push({ path, items });
      } else if (!skippedAssignments) {
        warnings.push(`${noticeLabel} — 문자로 생성할 협정 조합이 없습니다.`);
      }
    } catch (error) {
      signal?.throwIfAborted();
      warnings.push(`${noticeLabel} — ${error?.message || '저장된 협정을 불러오지 못했습니다.'}`);
    }
  }

  signal?.throwIfAborted();
  return { messages: groupBoardSmsMessages(boards), warnings };
}
