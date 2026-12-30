// Run with: node scripts/check-board-contract-shares.cjs
const assert = require('node:assert/strict');

(async () => {
  const { readContractShareOverride, remapContractShares } = await import('../src/shared/agreements/boardContractShares.js');
  const { buildBoardSmsItems, groupBoardSmsMessages } = await import('../src/shared/agreements/boardSms.js');
  const { buildInconMemoText } = await import('../src/shared/agreements/calculations/inconMemo.js');
  const { generateOne } = await import('../src/shared/agreements/generator.js');

  const groupAssignments = [['rep-a', 'region-b'], ['rep-c', null]];
  const groupContractShares = [['', '30'], ['50', '']];
  const movedAssignments = [['rep-c', 'rep-a'], ['region-b', null]];
  assert.deepEqual(remapContractShares(groupAssignments, movedAssignments, groupContractShares), [['50', ''], ['30', '']]);
  assert.deepEqual(remapContractShares(groupAssignments, [['rep-a', 'region-new']], groupContractShares), [['', '']]);
  assert.deepEqual(remapContractShares(groupAssignments, [['rep-c', null]], groupContractShares), [['50', '']]);
  assert.deepEqual(groupContractShares, [['', '30'], ['50', '']], 'remapping does not mutate the original');
  assert.equal(readContractShareOverride('0'), '0');
  assert.equal(readContractShareOverride('100.01'), null);
  assert.equal(readContractShareOverride('30.'), '30');
  assert.equal(readContractShareOverride('.5'), '0.5');

  const participantMap = new Map([
    ['rep-a', { candidate: { name: 'A', bizNo: '111-11-11111' } }],
    ['region-b', { candidate: { name: 'B', bizNo: '222-22-22222' } }],
  ]);
  const sampleBoard = {
    owner: 'MOIS',
    groupAssignments: [groupAssignments[0]],
    groupShares: [['70', '25.68']],
    groupContractShares: [groupContractShares[0]],
    participantMap,
    isSplitAssignedSlot: () => false,
  };
  const build = (noticeNo, overrides = {}) => buildBoardSmsItems({
    ...sampleBoard, noticeNo, title: `공고 ${noticeNo}`, ...overrides,
  }).items;

  const first = build('1');
  assert.match(generateOne(first[0]), /A 70%\nB 30% \[222-22-22222\]/);
  assert.deepEqual(sampleBoard.groupShares, [['70', '25.68']], 'SMS uses its own percentage without mutating the scoring shares');
  const second = build('2', { groupShares: [['70', '28']] });
  const third = build('3', { groupContractShares: [['', '29']] });
  const messages = groupBoardSmsMessages([
    { path: 'one', items: first }, { path: 'two', items: second }, { path: 'three', items: third },
  ]);
  assert.deepEqual(messages.map(({ noticeCount }) => noticeCount), [2, 1]);
  assert.match(messages[0].text, /총 2건, 협정 부탁드립니다\./);
  assert.match(messages[1].text, /B 29%/);

  const unrelated = [{ ...first[0], noticeNo: '다른 공고', members: [
    { ...first[0].members[0], name: 'C', bizNo: '3333333333' },
  ] }];
  const adjacentMessages = groupBoardSmsMessages([
    { path: 'one', items: first }, { path: 'unrelated', items: unrelated },
    { path: 'three', items: third }, { path: 'two', items: second },
  ]);
  assert.deepEqual(adjacentMessages.map(({ noticeCount }) => noticeCount), [2, 1, 1]);
  assert.match(adjacentMessages[0].text, /B 30%/);
  assert.match(adjacentMessages[1].text, /B 29%/);
  assert.match(adjacentMessages[2].text, /C 30%/);

  const legacyBoard = build('4', { groupContractShares: undefined });
  const clearedOverride = build('5', { groupContractShares: [['', '']] });
  for (const [item] of [legacyBoard, clearedOverride]) assert.match(generateOne(item), /B 25\.68%/);
  const fractionalShare = build('6', { groupContractShares: [['', '0.5']] });
  assert.match(generateOne(fractionalShare[0]), /B 0\.5%/);
  const zeroShare = build('7', { groupContractShares: [['', '0']] });
  assert.match(generateOne(zeroShare[0]), /B 0%/);

  const memoBoard = {
    groupAssignments: [['leader', 'member', null, 'split'], ['leader'], ['leader']],
    groupShares: [['70', '25.68', '', '100'], ['90'], ['99']],
    groupContractShares: [['70.5', '', '', '0'], ['100'], ['99']],
    groupApprovals: ['알림', '', '취소'],
    participantMap: new Map([
      ['leader', { candidate: { name: '아람이엔테크㈜' } }],
      ['member', { candidate: { name: '구성사', bizNo: '2222222222' } }],
      ['split', { candidate: { name: '분담사' } }],
    ]),
    isSplitAssignedSlot: (slotIndex) => slotIndex === 3,
    splitLabel: '소방분담',
  };
  assert.equal(buildInconMemoText(memoBoard), '아람이엔테크㈜ 70.5%\n구성사 25.68% [222-22-22222]\n\n소방분담  분담사 0%\n\n아람이엔테크 단독');
  assert.match(buildInconMemoText({ ...memoBoard, groupContractShares: [['', '29.5']] }), /아람이엔테크㈜ 70%\n구성사 29\.5% \[222-22-22222\]/);
  assert.equal(buildInconMemoText({ ...memoBoard, groupContractShares: undefined }), '아람이엔테크㈜ 70%\n구성사 25.68% [222-22-22222]\n\n소방분담  분담사 100%\n\n아람이엔테크㈜ 90%');
  assert.deepEqual(memoBoard.groupShares, [['70', '25.68', '', '100'], ['90'], ['99']]);

  const mixedSectionMemo = buildInconMemoText({
    groupAssignments: [['lower'], ['lower', 'upper'], ['lower', null, 'electric']],
    groupShares: [[100], [60, 40], [100, '', 100]],
    participantMap: new Map([
      ['lower', { candidate: { name: '지음이엔아이㈜' } }],
      ['upper', { candidate: { name: '아람이엔테크㈜' } }],
      ['electric', { candidate: { name: '일렉트릭(주)', bizNo: '212-81-53400' } }],
    ]),
    isSplitAssignedSlot: (slotIndex) => slotIndex === 2,
    splitLabel: '소방분담',
  });
  assert.equal(mixedSectionMemo, [
    '지음이엔아이㈜ 60%\n아람이엔테크㈜ 40%',
    '지음이엔아이 단독\n\n소방분담  일렉트릭(주) 100%',
    '-----------\n\n지음이엔아이 단독',
  ].join('\n\n'));

  console.log('PASS: actual share overrides, reassignment, score isolation, single and batch SMS, Incon memo, and legacy defaults');
})().catch((error) => { console.error(error); process.exitCode = 1; });
