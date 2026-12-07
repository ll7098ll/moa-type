import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { Check, Copy, Smartphone, Tablet, X } from 'lucide-react';
import { api } from '../api';
import { useStudio } from '../context/StudioContext';
import type { HealthInfo } from '../types';

export const QrCompanionModal: React.FC = () => {
  const { showQr, setShowQr } = useStudio();
  const location = useLocation();
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!showQr) return;
    let alive = true;
    const port = window.location.port ? Number(window.location.port) : 8000;
    const targetPath = location.pathname.startsWith('/studio/') ? location.pathname : '';
    api
      .getHealth(port, targetPath)
      .then((h) => {
        if (alive) setHealth(h);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [showQr, location.pathname]);

  if (!showQr) return null;

  const copyUrl = async () => {
    if (!health?.lan_url) return;
    try {
      await navigator.clipboard.writeText(health.lan_url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-obsidian/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={() => setShowQr(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-surface rounded-2xl border border-hairline shadow-2xl max-w-md w-full p-6 flex flex-col gap-4 animate-fade-up"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-vermilion-soft text-vermilion flex items-center justify-center">
              <Tablet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-ink">태블릿 / 모바일 펜 필기 연동</h2>
              <p className="text-[11px] text-ink-3">Apple Pencil · Galaxy S-Pen 실시간 동기화</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowQr(false)}
            className="p-1.5 rounded-lg hover:bg-surface-muted text-ink-3 hover:text-ink transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-ink-2 leading-relaxed">
          PC와 같은 Wi-Fi에 연결된 태블릿 카메라로 아래 QR을 스캔하면{' '}
          <strong className="text-ink">현재 작업 중인 페이지</strong>가 태블릿에 바로 열립니다.
          작성한 획은 이 PC 프로젝트에 즉시 저장됩니다.
        </p>

        {health?.qr_data_url ? (
          <div className="flex flex-col items-center gap-3 py-4 px-3 bg-paper rounded-xl border border-hairline">
            <img
              src={health.qr_data_url}
              alt="LAN Companion QR Code"
              className="w-48 h-48 rounded-xl border border-hairline bg-white p-2.5 shadow-xs"
            />
            <div className="flex items-center gap-1.5 max-w-full">
              <code className="text-[11px] px-3 py-1.5 rounded-lg bg-obsidian text-paper font-mono truncate max-w-[270px]">
                {health.lan_url}
              </code>
              <button
                type="button"
                onClick={copyUrl}
                className="p-1.5 rounded-lg border border-hairline bg-surface hover:bg-surface-muted text-ink-2 transition"
                title="주소 복사"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-jade" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        ) : health?.status === 'demo' ? (
          <div className="p-6 text-center text-xs text-ink-2 bg-paper rounded-xl border border-hairline leading-relaxed">
            <strong className="text-ink block mb-1">로컬 PC 실행 전용 기능입니다</strong>
            GitHub Pages 웹 데모에서는 로컬 Wi-Fi QR 연동이 비활성화됩니다. PC에서 <code>start.bat</code>을 실행하면 같은 Wi-Fi의 아이패드·갤럭시탭과 즉시 연결됩니다.
          </div>
        ) : (
          <div className="p-8 text-center text-xs text-ink-3 bg-paper rounded-xl border border-hairline">
            로컬 네트워크 QR 생성 중...
          </div>
        )}

        <div className="flex items-start gap-2.5 text-[11px] text-ink-2 bg-ochre-soft/60 border border-ochre/20 rounded-xl p-3">
          <Smartphone className="w-4 h-4 text-ochre shrink-0 mt-0.5" />
          <span>
            접속이 안 될 경우 Windows 방화벽에서 로컬 네트워크 포트(<code>8000</code>/<code>5173</code>)
            허용을 확인해 주세요.
          </span>
        </div>
      </div>
    </div>
  );
};
