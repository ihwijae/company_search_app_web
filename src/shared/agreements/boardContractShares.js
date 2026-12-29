// Board share fields contain percentages, including values below 1%.
export function readContractShareOverride(value) {
  const text = String(value ?? '').trim();
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) || Number(text) > 100) return null;
  return text.replace(/^\./, '0.').replace(/\.$/, '');
}

export function remapContractShares(previousAssignments, nextAssignments, previousShares) {
  const previousSlots = new Map();
  previousAssignments.forEach((group, groupIndex) => {
    group.forEach((uid, slotIndex) => {
      if (!uid) return;
      const value = previousShares[groupIndex]?.[slotIndex] ?? '';
      // An older board can contain a repeated UID, so only move unambiguous overrides.
      previousSlots.set(uid, previousSlots.has(uid) ? '' : value);
    });
  });
  return nextAssignments.map((group, groupIndex) => group.map((uid, slotIndex) => {
    if (!uid) return '';
    if (previousAssignments[groupIndex]?.[slotIndex] === uid) return previousShares[groupIndex]?.[slotIndex] ?? '';
    return previousSlots.get(uid) ?? '';
  }));
}
