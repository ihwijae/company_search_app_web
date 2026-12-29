import React from 'react';
import { generateAgreementBatchSms } from '../services/agreementBatchSmsService.js';

export default function useAgreementBatchSms(open, availableItems, listReady) {
  const [selectedPaths, setSelectedPaths] = React.useState(() => new Set());
  const [preview, setPreview] = React.useState(null);
  const [generating, setGenerating] = React.useState(false);
  const [generationError, setGenerationError] = React.useState('');
  const requestRef = React.useRef(null);

  const itemsByPath = React.useMemo(
    () => new Map(availableItems.map((item) => [item.path, item])),
    [availableItems],
  );
  const selectedItems = Array.from(selectedPaths, (path) => itemsByPath.get(path)).filter(Boolean);

  React.useEffect(() => {
    if (!listReady) return;
    setSelectedPaths((previous) => {
      const current = new Set([...previous].filter((path) => itemsByPath.has(path)));
      return current.size === previous.size ? previous : current;
    });
  }, [itemsByPath, listReady]);

  React.useEffect(() => {
    if (!open) {
      setSelectedPaths(new Set());
      setPreview(null);
      setGenerating(false);
      setGenerationError('');
      return undefined;
    }
    return () => {
      requestRef.current?.abort();
      requestRef.current = null;
    };
  }, [open]);

  const setSelected = (path, checked) => {
    setGenerationError('');
    setSelectedPaths((previous) => {
      const next = new Set(previous);
      if (checked) next.add(path);
      else next.delete(path);
      return next;
    });
  };

  const clearSelection = () => {
    setSelectedPaths(new Set());
    setGenerationError('');
  };

  const generate = async () => {
    if (requestRef.current || selectedItems.length < 2) return;
    const controller = new AbortController();
    requestRef.current = controller;
    setGenerating(true);
    setGenerationError('');
    try {
      const result = await generateAgreementBatchSms(selectedItems, controller.signal);
      if (!controller.signal.aborted) {
        setPreview({ ...result, selectedCount: selectedItems.length });
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setGenerationError(error?.message || '다중 협정 문자 생성에 실패했습니다.');
      }
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        setGenerating(false);
      }
    }
  };

  return {
    selectedPaths, selectedCount: selectedItems.length, setSelected, clearSelection,
    preview, generating, generationError, generate, closePreview: () => setPreview(null),
  };
}
