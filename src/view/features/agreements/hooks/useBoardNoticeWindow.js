import React from 'react';
import { copyDocumentStyles } from '../../../../utils/windowBridge.js';

export default function useBoardNoticeWindow(boardOpen) {
  const sessionRef = React.useRef(null);
  const [noticePortalContainer, setNoticePortalContainer] = React.useState(null);

  const closeNoticeWindow = React.useCallback(() => {
    const session = sessionRef.current;
    if (!session) return;
    sessionRef.current = null;
    session.removeListeners();
    if (!session.child.closed) session.child.close();
    setNoticePortalContainer(null);
  }, []);

  const openNoticeWindow = React.useCallback((sourceDocument) => {
    const active = sessionRef.current;
    if (active && !active.child.closed) {
      active.child.focus();
      return true;
    }
    closeNoticeWindow();

    const opener = sourceDocument?.defaultView;
    if (!opener) return false;
    const width = Math.min(960, opener.screen.availWidth);
    const height = Math.min(820, opener.screen.availHeight);
    const child = opener.open('', '_blank', `popup,width=${width},height=${height},resizable=yes,scrollbars=yes`);
    if (!child) return false;

    const childDocument = child.document;
    childDocument.title = '공고정보 입력';
    childDocument.documentElement.lang = 'ko';
    const viewport = childDocument.createElement('meta');
    viewport.name = 'viewport';
    viewport.content = 'width=device-width, initial-scale=1';
    childDocument.head.appendChild(viewport);
    childDocument.body.style.margin = '0';
    const container = childDocument.createElement('div');
    childDocument.body.appendChild(container);
    copyDocumentStyles(sourceDocument, childDocument);

    const handleChildPageHide = () => {
      if (sessionRef.current?.child !== child) return;
      sessionRef.current = null;
      removeListeners();
      setNoticePortalContainer(null);
    };
    const removeListeners = () => {
      child.removeEventListener('pagehide', handleChildPageHide);
      opener.removeEventListener('pagehide', closeNoticeWindow);
    };
    child.addEventListener('pagehide', handleChildPageHide);
    opener.addEventListener('pagehide', closeNoticeWindow);
    sessionRef.current = { child, removeListeners };
    setNoticePortalContainer(container);
    child.focus();
    return true;
  }, [closeNoticeWindow]);

  React.useEffect(() => {
    if (!boardOpen) closeNoticeWindow();
  }, [boardOpen, closeNoticeWindow]);

  React.useEffect(() => closeNoticeWindow, [closeNoticeWindow]);

  return { noticePortalContainer, openNoticeWindow, closeNoticeWindow };
}
