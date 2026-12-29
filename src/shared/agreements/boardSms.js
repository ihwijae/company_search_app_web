import { getBizNo, getCompanyName, normalizeBizNo } from './boardCandidateFields.js';
import { readContractShareOverride } from './boardContractShares.js';
import { formatSmsShare, generateOne } from './generator.js';

const SOLO_EXCLUSIONS = new Set([
  '아람이엔테크㈜',
  '㈜우진일렉트',
  '에코엠이엔씨㈜',
  '㈜지음쏠라테크',
]);

export function buildBoardSmsItems({
  groupAssignments = [],
  groupShares = [],
  groupContractShares,
  groupApprovals = [],
  participantMap,
  selectedGroups,
  owner,
  noticeNo,
  title,
  splitIndustryLabel,
  isSplitAssignedSlot,
  requireResolvedAssignments = false,
}) {
  const items = [];
  let skippedAssignments = 0;

  groupAssignments.forEach((memberIds, groupIndex) => {
    if (!Array.isArray(memberIds)) return;
    if (selectedGroups?.size && !selectedGroups.has(groupIndex)) return;
    const approval = String(groupApprovals[groupIndex] || '').trim();
    if (approval === '알림' || approval === '취소') return;

    const slottedMembers = memberIds
      .map((uid, slotIndex) => ({ slotIndex, entry: uid ? participantMap.get(uid) : null }))
      .filter(({ entry }) => Boolean(entry));
    if (requireResolvedAssignments && memberIds.some((uid) => uid && !participantMap.has(uid))) {
      skippedAssignments += 1;
      return;
    }
    if (!slottedMembers.length) return;

    const leaderEntry = slottedMembers[0].entry;
    const leaderName = String(getCompanyName(leaderEntry.candidate) || '').trim();
    if (slottedMembers.length === 1 && SOLO_EXCLUSIONS.has(leaderName)) return;

    const shares = groupShares[groupIndex];
    const contractShares = groupContractShares?.[groupIndex];
    const toSmsMember = (entry, slotIndex) => ({
      name: getCompanyName(entry.candidate),
      bizNo: normalizeBizNo(getBizNo(entry.candidate)),
      share: readContractShareOverride(contractShares?.[slotIndex]) ?? (shares?.[slotIndex] || '0'),
      shareIsPercent: true,
    });
    const splitSlot = slottedMembers.find(({ slotIndex }) => isSplitAssignedSlot(slotIndex));
    const members = slottedMembers
      .slice(1)
      .filter(({ slotIndex }) => !isSplitAssignedSlot(slotIndex))
      .map(({ entry, slotIndex }) => toSmsMember(entry, slotIndex));
    items.push({
      owner, noticeNo, title, approval,
      leader: toSmsMember(leaderEntry, 0),
      members,
      splitMember: splitSlot ? {
        ...toSmsMember(splitSlot.entry, splitSlot.slotIndex),
        label: `${String(splitIndustryLabel || '').trim() || '분담'}분담`,
      } : null,
    });
  });

  return { items, skippedAssignments };
}

function coalitionKey(item) {
  const participantKey = (member) => {
    const bizNo = normalizeBizNo(member.bizNo);
    const share = Number(formatSmsShare(member.share, member.shareIsPercent));
    return bizNo.length === 10 && Number.isFinite(share) ? `${bizNo}:${share}` : null;
  };
  const leader = participantKey(item.leader);
  const members = item.members.map(participantKey);
  const split = item.splitMember ? participantKey(item.splitMember) : null;
  if (!leader || members.includes(null) || (item.splitMember && !split)) return null;
  return JSON.stringify([
    String(item.owner || '').trim(), leader, members.sort(), split, item.splitMember?.label || '',
  ]);
}

export function groupBoardSmsMessages(boards) {
  const groups = new Map();

  for (const { path, items } of boards) {
    for (const item of items) {
      const key = coalitionKey(item) ?? Symbol();
      if (!groups.has(key)) groups.set(key, { item, notices: new Map() });
      const { notices } = groups.get(key);
      const noticeKey = String(item.noticeNo || '').trim().toUpperCase() || path;
      if (!notices.has(noticeKey)) notices.set(noticeKey, { noticeNo: item.noticeNo, title: item.title });
    }
  }

  return Array.from(groups.values(), ({ item, notices }) => ({
    noticeCount: notices.size,
    text: generateOne(item, Array.from(notices.values())),
  }));
}
