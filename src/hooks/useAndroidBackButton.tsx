import { useEffect, useRef, useCallback, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useNavigate, useLocation } from 'react-router-dom';
import type { PluginListenerHandle } from '@capacitor/core';
import { runBackButtonOverride } from '@/navigation/backButtonOverride';

const DOUBLE_BACK_EXIT_PATHS = ['/', '/accounts'];
const DOUBLE_BACK_INTERVAL = 2000;

const ToastPortal: React.FC<{
  message: string | null;
  visible: boolean;
}> = ({ message, visible }) => {
  if (!message) return null;

  return createPortal(
    <div
      data-kiyo-toast="true"
      className={`kiyo-toast ${!visible ? 'exiting' : ''}`}
      data-exiting={!visible ? 'true' : 'false'}
    >
      {message}
    </div>,
    document.body
  );
};

function AndroidBackButtonHandler(): React.ReactElement {
  const navigate = useNavigate();
  const location = useLocation();
  const lastBackPress = useRef<number>(-DOUBLE_BACK_INTERVAL);
  const toastTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pathnameRef = useRef(location.pathname);
  const toastVisibleRef = useRef(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastVisible, setToastVisible] = useState(false);

  const clearToast = useCallback((instant = false) => {
    if (toastTimeout.current) {
      clearTimeout(toastTimeout.current);
      toastTimeout.current = null;
    }
    
    if (!instant && toastVisibleRef.current) {
      toastVisibleRef.current = false;
      setToastVisible(false);
      setTimeout(() => {
        setToastMessage(null);
      }, 200);
    } else {
      toastVisibleRef.current = false;
      setToastVisible(false);
      setToastMessage(null);
    }
  }, []);

  const showToast = useCallback((message: string) => {
    clearToast(true);
    setToastMessage(message);
    requestAnimationFrame(() => {
      toastVisibleRef.current = true;
      setToastVisible(true);
    });

    toastTimeout.current = setTimeout(() => {
      clearToast(false);
    }, DOUBLE_BACK_INTERVAL);
  }, [clearToast]);

  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return;

    if (pathnameRef.current === location.pathname) {
      pathnameRef.current = location.pathname;
      return;
    }

    pathnameRef.current = location.pathname;
    clearToast(false);
    lastBackPress.current = -DOUBLE_BACK_INTERVAL;
  }, [location.pathname, clearToast]);

  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return;

    const handler = () => {
      if (runBackButtonOverride()) return;
      const now = Date.now();
      const isExitPath = DOUBLE_BACK_EXIT_PATHS.includes(pathnameRef.current);

      const timeSinceLastPress = now - lastBackPress.current;
      const isDoubleBack = timeSinceLastPress > 0 && timeSinceLastPress < DOUBLE_BACK_INTERVAL;

      if (isExitPath && isDoubleBack) {
        clearToast(false);
        App.exitApp();
      } else if (isExitPath) {
        lastBackPress.current = now;
        showToast('한 번 더 누르면 앱이 종료됩니다.');
      } else if (window.history.length > 1) {
        navigate(-1);
        lastBackPress.current = now;
      } else {
        App.exitApp();
      }
    };

    let listener: PluginListenerHandle | null = null;
    let cancelled = false;

    App.addListener('backButton', handler).then(l => {
      if (cancelled) {
        l.remove();
      } else {
        listener = l;
      }
    });

    return () => {
      cancelled = true;
      listener?.remove();
      listener = null;
      clearToast(true);
    };
  }, [navigate, showToast, clearToast]);

  useEffect(() => {
    if (!toastVisible && toastMessage) {
      const timer = setTimeout(() => {
        setToastMessage(null);
      }, 200);
      return () => clearTimeout(timer);
    }
  }, [toastVisible, toastMessage]);

  const toastPortal = useMemo(() => (
    <ToastPortal message={toastMessage} visible={toastVisible} />
  ), [toastMessage, toastVisible]);

  return toastPortal;
}

export default AndroidBackButtonHandler;