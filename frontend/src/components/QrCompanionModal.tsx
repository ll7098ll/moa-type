import React from 'react';
import { Smartphone, Tablet, X } from 'lucide-react';
import type { HealthInfo } from '../types';

interface QrCompanionModalProps {
  open: boolean;
  health: HealthInfo | null;
  onClose: () => void;
}

export const QrCompanionModal: React.FC<QrCompanionModalProps> = ({ open, health, onClose }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-stone-200 shadow-xl max-w-md w-full p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Tablet className="w-5 h-5 text-amber-600" />
            <h2 className="text-base font-bold text-stone-900">태블릿 / 모바일 펜 필기 연동</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-stone-600 leading-relaxed">
          PC와 같은 Wi-Fi에 연결된 <strong>아이패드(Apple Pencil)</strong>나{' '}
          <strong>갤럭시탭(S-Pen)</strong> 카메라로 아래 QR 코드를 스캔하세요. 작성한 손글씨가 이
          PC 프로젝트에 실시간으로 저장됩니다.
        </p>

        {health?.qr_data_url ? (
          <div className="flex flex-col items-center gap-3 py-3 bg-stone-50 rounded-xl border border-stone-200">
            <img
              src={health.qr_data_url}
              alt="LAN Companion QR Code"
              className="w-48 h-48 rounded-lg border border-stone-200 bg-white p-2"
            />
            <code className="text-xs px-3 py-1 rounded-full bg-stone-900 text-amber-100 font-mono">
              {health.lan_url}
            </code>
          </div>
        ) : (
          <div className="p-6 text-center text-xs text-stone-500">네트워크 정보를 불러오는 중...</div>
        )}

        <div className="flex items-start gap-2 text-[11px] text-stone-500 bg-amber-50/70 border border-amber-200/80 rounded-xl p-3">
          <Smartphone className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <span>
            접속이 안 될 경우 Windows 방화벽에서 로컬 네트워크 포트(8000/5173) 허용을 확인해 주세요.
          </span>
        </div>
      </div>
    </div>
  );
};
