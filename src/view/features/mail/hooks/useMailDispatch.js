import { useRef, useState } from 'react';
import mailClient from '../../../../shared/mailClient.js';
import { canSendDelivery, summarizeDeliveries } from '../services/deliveryStatus.js';
import useMailDeliveryStatus from './useMailDeliveryStatus.js';

function dispatchProgress(queue, index, phase) {
  const { recipient, target } = queue[index];
  return {
    total: queue.length,
    processed: index,
    company: recipient.vendorName?.trim() || recipient.email || target.to,
    phase,
  };
}

export default function useMailDispatch({
  project, targets, recipients, resolveSmtpConfig, prepareDeliveryMessage,
  sendDelay, confirm, showStatusMessage,
}) {
  const sendingRef = useRef(false);
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState(null);
  const [deliveryRows, setDeliveryRow] = useMailDeliveryStatus(project, targets, sending);

  const resolveDelivery = async (recipient, delivery, status) => {
    const completed = status === 'completed';
    const confirmed = await confirm({
      title: completed ? '발송 완료로 기록' : '미발송 확인',
      message: completed
        ? `${delivery.address} 주소로 발송된 것을 확인했나요?`
        : `${delivery.address} 주소로 발송되지 않은 것을 확인했나요? 다음 발송에 이 주소가 포함됩니다.`,
      confirmText: completed ? '완료로 기록' : '재발송 허용',
      tone: 'warning',
    });
    if (!confirmed || sendingRef.current) return;
    try {
      const result = await mailClient.deliveryRequest('resolve-delivery', {
        project,
        target: targets.find((item) => item.recipientId === recipient.id),
        address: delivery.address,
        attempt: delivery.attempt,
        status,
      });
      setDeliveryRow(recipient.id, result);
    } catch (error) {
      showStatusMessage(error.message, { type: 'error' });
    }
  };

  const sendPending = async () => {
    if (sendingRef.current || !project) return;
    if (!targets.length) {
      showStatusMessage('발송 대상이 없습니다. 수신 이메일을 확인해 주세요.', { type: 'warning' });
      return;
    }

    sendingRef.current = true;
    setSending(true);
    try {
      const { results } = await mailClient.deliveryRequest('delivery-status', {
        project,
        targets,
      });
      const candidates = results.filter(({ recipientId, deliveries }) => {
        setDeliveryRow(recipientId, { deliveries });
        return deliveries.some(canSendDelivery);
      });
      const ready = candidates.flatMap(({ recipientId, deliveries }) => {
        const recipient = recipients.find((item) => item.id === recipientId);
        const target = targets.find((item) => item.recipientId === recipientId);
        const attachments = recipient.attachments || [];
        const hasFiles = attachments.length && attachments.every((attachment) => (
          attachment?.file || attachment?.path || attachment?.pathname
        ));
        return hasFiles ? [{ recipient, target, deliveries }] : [];
      });
      const missing = candidates.length - ready.length;
      const completed = results.filter(({ deliveries }) => summarizeDeliveries(deliveries) === 'completed').length;
      const held = results.filter(({ deliveries }) => deliveries.some(({ status }) => (
        status === 'unknown' || status === 'sending'
      )) && !deliveries.some(canSendDelivery)).length;
      if (!ready.length) {
        const details = [
          completed && `기존 완료 ${completed}곳`,
          held && `확인 대기 ${held}곳`,
          missing && `첨부 필요 ${missing}곳`,
        ].filter(Boolean);
        showStatusMessage(details.length ? details.join(' / ') : '발송할 주소가 없습니다.', {
          type: held || missing || !completed ? 'warning' : 'info',
        });
        return;
      }

      if (ready.some(({ recipient, deliveries }) => ['완료', '발송 중'].includes(recipient.status)
        && deliveries.every(({ attempt }) => !attempt))) {
        const confirmed = await confirm({
          title: '이전 발송 건 확인',
          message: '이전 화면에 완료 또는 발송 중으로 남아 있고 서버 기록은 없는 업체가 있습니다. 이미 보낸 주소가 있다면 취소하고 발송 대상을 확인해 주세요.',
          confirmText: '발송 계속',
          tone: 'warning',
        });
        if (!confirmed) return;
      }

      const smtpConfig = resolveSmtpConfig();
      const delayMs = Math.max(0, Number(sendDelay) || 0) * 1000;
      const counts = { completed: 0, failed: 0, unknown: 0, skipped: 0 };

      for (const [index, { recipient, target }] of ready.entries()) {
        setProgress(dispatchProgress(ready, index, 'preparing'));
        try {
          const message = await prepareDeliveryMessage(recipient, target, smtpConfig);
          setProgress(dispatchProgress(ready, index, 'sending'));
          let result;
          try {
            result = await mailClient.deliveryRequest('send-delivery', {
              project,
              connection: smtpConfig.connection,
              message,
            });
          } catch (error) {
            counts.unknown += 1;
            showStatusMessage(`${recipient.vendorName || target.to}: 발송 요청 결과를 확인할 수 없습니다. (${error.message})`, { type: 'warning' });
            continue;
          }
          setDeliveryRow(recipient.id, result);
          if (result.skipped) {
            counts.skipped += 1;
          } else {
            const attempted = result.deliveries.filter(({ attempt }) => attempt === result.attempt);
            const status = summarizeDeliveries(attempted);
            if (status === 'completed') counts.completed += 1;
            else if (status === 'unknown' || status === 'sending') counts.unknown += 1;
            else if (attempted.some(({ status: addressStatus }) => addressStatus === 'failed')) counts.failed += 1;
          }
        } catch (error) {
          counts.failed += 1;
          showStatusMessage(`${recipient.vendorName || target.to}: ${error.message}`, { type: 'warning' });
        } finally {
          if (delayMs > 0 && index + 1 < ready.length) {
            setProgress(dispatchProgress(ready, index + 1, 'waiting'));
            await new Promise((resolve) => setTimeout(resolve, delayMs));
          }
        }
      }

      const details = [
        `완료 ${counts.completed}곳`,
        completed && `기존 완료 ${completed}곳 건너뜀`,
        counts.failed && `실패 또는 일부 완료 ${counts.failed}곳`,
        counts.unknown && `확인 필요 ${counts.unknown}곳`,
        held && `확인 대기 ${held}곳`,
        counts.skipped && `건너뜀 ${counts.skipped}곳`,
        missing && `첨부 필요 ${missing}곳`,
      ].filter(Boolean);
      showStatusMessage(details.join(' / '), {
        type: counts.failed || counts.unknown || held || missing ? 'warning' : 'success',
      });
    } catch (error) {
      showStatusMessage(error?.message || '메일 발송 중 오류가 발생했습니다.', { type: 'error' });
    } finally {
      sendingRef.current = false;
      setSending(false);
      setProgress(null);
    }
  };

  return { sending, progress, deliveryRows, sendPending, resolveDelivery };
}
