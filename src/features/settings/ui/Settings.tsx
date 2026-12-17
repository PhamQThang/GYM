import React, { useEffect, useState, useRef } from 'react';
import { useTrackerStore } from '../../tracker/model/tracker-store';
import {
  assignTrackerOwner,
  readLegacyTrackerBackup,
  validateImportPayload,
  type ImportResult
} from '../../tracker/model/data-management';
import {
  Save,
  Download,
  Upload,
  UserCircle,
  Target,
  Database,
  LogOut
} from 'lucide-react';
import { ThemeSettings } from '../../../shared/ui/ThemeToggle';
import { showToast } from '../../../shared/lib/toast';
import { downloadTrackerBackup } from '../../tracker/ui/download-tracker-backup';
import { type GoalType } from '../../tracker/model/types';
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent
} from '../../../shared/ui/Card';

function readBrowserSnapshot() {
  try {
    return localStorage.getItem('pulse-kinetic-storage');
  } catch {
    return null;
  }
}

export default function Settings({ onSignOut }: { onSignOut?: () => void }) {
  const user = useTrackerStore((s) => s.user);
  const updateUser = useTrackerStore((s) => s.updateUser);
  const importState = useTrackerStore((s) => s.importState);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingReader = useRef<FileReader | null>(null);
  const [hasBrowserSnapshot] = useState(() => Boolean(readBrowserSnapshot()));

  useEffect(() => () => pendingReader.current?.abort(), []);

  // Local buffering for UI text inputs
  const [localName, setLocalName] = useState(user.name);
  const [localHeight, setLocalHeight] = useState<string | number>(
    user.height ?? ''
  );
  const [localTargetWeight, setLocalTargetWeight] = useState<string | number>(
    user.target_weight || ''
  );
  const [localGoal, setLocalGoal] = useState<GoalType | ''>(
    user.goal_type ?? ''
  );

  const [localCals, setLocalCals] = useState<string | number>(
    user.target_calories
  );
  const [localPro, setLocalPro] = useState<string | number>(
    user.target_protein
  );
  const [localCarbs, setLocalCarbs] = useState<string | number>(
    user.target_carbs
  );
  const [localFat, setLocalFat] = useState<string | number>(user.target_fat);

  const [importWarnings, setImportWarnings] = useState<string[]>([]);

  const handleSaveProfile = () => {
    const h = localHeight === '' ? undefined : Number(localHeight);
    const tw = Number(localTargetWeight);
    if (!localName.trim())
      return showToast('Tên không được để trống.', 'error');
    if (h !== undefined && (!Number.isFinite(h) || h <= 0))
      return showToast('Chiều cao phải là số dương.', 'error');
    if (localTargetWeight !== '' && (!Number.isFinite(tw) || tw <= 0))
      return showToast('Cân nặng mục tiêu phải là số dương.', 'error');

    updateUser({
      name: localName.trim(),
      height: h,
      target_weight: tw,
      goal_type: localGoal || undefined
    });
  };

  const handleSaveNutrition = () => {
    const cal = Number(localCals);
    const p = Number(localPro);
    const c = Number(localCarbs);
    const f = Number(localFat);

    if ([cal, p, c, f].some((v) => isNaN(v) || v < 0)) {
      return showToast(
        'Chỉ được nhập số không âm vào bảng dinh dưỡng.',
        'error'
      );
    }

    updateUser({
      target_calories: cal,
      target_protein: p,
      target_carbs: c,
      target_fat: f
    });
  };

  const restore = (result: ImportResult) => {
    setImportWarnings([]);
    if (!result.success) return showToast(result.error, 'error');
    if (useTrackerStore.getState().user.id !== user.id) return;
    if (
      !window.confirm(
        'Thay thế dữ liệu của tài khoản đang đăng nhập bằng bản sao này?'
      )
    )
      return;

    const restored = assignTrackerOwner(result.data, user.id);
    importState(restored);
    setImportWarnings(result.warnings);
    const profile = restored.user;
    setLocalName(profile.name);
    setLocalHeight(profile.height ?? '');
    setLocalTargetWeight(profile.target_weight || '');
    setLocalGoal(profile.goal_type ?? '');
    setLocalCals(profile.target_calories);
    setLocalPro(profile.target_protein);
    setLocalCarbs(profile.target_carbs);
    setLocalFat(profile.target_fat);
    showToast('Đã nhập bản sao. Đang chờ đồng bộ…', 'info');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;

    pendingReader.current?.abort();
    const reader = new FileReader();
    pendingReader.current = reader;
    reader.onload = () => restore(validateImportPayload(String(reader.result)));
    reader.onerror = () => showToast('Không đọc được tệp sao lưu.', 'error');
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300 pb-20">
      {importWarnings.length > 0 && (
        <div
          role="status"
          className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-300 text-sm"
        >
          {importWarnings.map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
        </div>
      )}
      <header className="intro-surface rounded-3xl border border-[var(--color-border)] px-5 py-6 sm:px-8">
        <h1 className="mb-1 text-3xl font-bold tracking-tight">Cài đặt</h1>
        <p className="text-sm text-[var(--color-text-muted)]">
          Cá nhân hoá trải nghiệm và sao lưu dữ liệu tracker đã đồng bộ.
        </p>
      </header>

      <Card>
        <ThemeSettings />
      </Card>

      {/* Profile Section */}
      <Card>
        <CardHeader className="border-b border-[var(--color-border)] mb-4">
          <CardTitle className="flex items-center gap-2 text-lg">
            <UserCircle className="w-5 h-5 text-[var(--color-primary)]" />
            Hồ Sơ Cá Nhân
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs uppercase tracking-widest text-[var(--color-text-muted)] mb-1 font-semibold">
                Tên Gọi
              </label>
              <input
                value={localName}
                onChange={(e) => setLocalName(e.target.value)}
                className="w-full bg-[var(--color-panel-bg)] border border-[var(--color-border)] px-4 py-2 rounded-xl focus:border-[var(--color-primary)] outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-widest text-[var(--color-text-muted)] mb-1 font-semibold">
                Chiều Cao (cm)
              </label>
              <input
                type="number"
                value={localHeight}
                onChange={(e) => setLocalHeight(e.target.value)}
                className="w-full bg-[var(--color-panel-bg)] border border-[var(--color-border)] px-4 py-2 rounded-xl focus:border-[var(--color-primary)] outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-widest text-[var(--color-text-muted)] mb-1 font-semibold">
                Mục Tiêu (Cân Nặng)
              </label>
              <input
                type="number"
                value={localTargetWeight}
                onChange={(e) => setLocalTargetWeight(e.target.value)}
                className="w-full bg-[var(--color-panel-bg)] border border-[var(--color-border)] px-4 py-2 rounded-xl focus:border-[var(--color-primary)] outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-widest text-[var(--color-text-muted)] mb-1 font-semibold">
                Chu Kỳ Hiện Tại
              </label>
              <select
                value={localGoal}
                onChange={(e) => setLocalGoal(e.target.value as GoalType | '')}
                className="w-full bg-[var(--color-panel-bg)] border border-[var(--color-border)] px-4 py-2 rounded-xl focus:border-[var(--color-primary)] outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)] appearance-none"
              >
                <option value="">Chưa đặt mục tiêu</option>
                <option value="Cut">Cut (Giảm Mỡ)</option>
                <option value="Maintenance">Maintain (Duy Trì)</option>
                <option value="Lean Bulk">Bulk (Tăng Cơ)</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end pt-2">
            <button
              onClick={handleSaveProfile}
              className="flex items-center gap-2 bg-[var(--color-app-bg)] hover:bg-[var(--color-primary)]/10 text-[var(--color-text-muted)] hover:text-[var(--color-primary)] border border-[var(--color-border)] hover:border-[var(--color-primary)]/30 px-6 py-2 rounded-xl text-sm font-semibold transition-all"
            >
              <Save className="w-4 h-4" /> Lưu Hồ Sơ
            </button>
          </div>
        </CardContent>
      </Card>

      {/* Nutrition Section */}
      <Card>
        <CardHeader className="border-b border-[var(--color-border)] mb-4">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Target className="w-5 h-5 text-orange-400" />
            Chỉ Tiêu Dinh Dưỡng
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs uppercase tracking-widest text-[var(--color-text-muted)] mb-1 font-semibold">
                Calories (kcal)
              </label>
              <input
                type="number"
                value={localCals}
                onChange={(e) => setLocalCals(e.target.value)}
                className="w-full bg-[var(--color-panel-bg)] border border-[var(--color-border)] px-4 py-2 rounded-xl focus:border-[var(--color-primary)] outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-widest text-[var(--color-text-muted)] mb-1 font-semibold">
                Protein (g)
              </label>
              <input
                type="number"
                value={localPro}
                onChange={(e) => setLocalPro(e.target.value)}
                className="w-full bg-[var(--color-panel-bg)] border border-[var(--color-border)] px-4 py-2 rounded-xl focus:border-blue-400 outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-widest text-[var(--color-text-muted)] mb-1 font-semibold">
                Carbs (g)
              </label>
              <input
                type="number"
                value={localCarbs}
                onChange={(e) => setLocalCarbs(e.target.value)}
                className="w-full bg-[var(--color-panel-bg)] border border-[var(--color-border)] px-4 py-2 rounded-xl focus:border-orange-400 outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-widest text-[var(--color-text-muted)] mb-1 font-semibold">
                Fat (g)
              </label>
              <input
                type="number"
                value={localFat}
                onChange={(e) => setLocalFat(e.target.value)}
                className="w-full bg-[var(--color-panel-bg)] border border-[var(--color-border)] px-4 py-2 rounded-xl focus:border-yellow-400 outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
              />
            </div>
          </div>
          <div className="flex justify-end pt-2">
            <button
              onClick={handleSaveNutrition}
              className="flex items-center gap-2 bg-[var(--color-app-bg)] hover:bg-orange-500/10 text-[var(--color-text-muted)] hover:text-orange-400 border border-[var(--color-border)] hover:border-orange-500/30 px-6 py-2 rounded-xl text-sm font-semibold transition-all"
            >
              <Save className="w-4 h-4" /> Lưu Macros
            </button>
          </div>
        </CardContent>
      </Card>

      {/* App Definitions (Read-Only Version) */}
      <Card>
        <CardHeader className="border-b border-[var(--color-border)] mb-4">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Database className="w-5 h-5 text-purple-400" />
            Cấu Hình & Lưu Trữ
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-8 mb-8 text-sm font-medium text-[var(--color-text-muted)]">
            <div>
              Hệ Mét:{' '}
              <span className="text-text-main ml-2">
                {user.weight_unit?.toUpperCase() || 'KG'}
              </span>
            </div>
            <div>
              Năng Lượng:{' '}
              <span className="text-text-main ml-2">
                {user.energy_unit?.toUpperCase() || 'KCAL'}
              </span>
            </div>
            <div>
              Phiên Bản: <span className="text-text-main ml-2">V1.0.8</span>
            </div>
          </div>

          <div className="flex flex-col gap-4 max-w-sm">
            <button
              onClick={downloadTrackerBackup}
              className="group flex items-center justify-between rounded-xl border border-[var(--color-border)] bg-[var(--color-app-bg)] p-4 text-left text-sm font-bold transition-colors hover:border-[var(--color-primary)]/30 hover:bg-[var(--color-primary)]/10 hover:text-[var(--color-primary)]"
            >
              <div className="flex flex-col">
                <span>Sao Lưu (Export)</span>
                <span className="mt-0.5 text-[10px] font-normal text-[var(--color-text-muted)]">
                  Tải xuống tệp .json toàn bộ hệ thống
                </span>
              </div>
              <Download className="size-5 text-[var(--color-text-muted)] group-hover:text-[var(--color-primary)]" />
            </button>

            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center justify-between bg-[var(--color-app-bg)] border border-[var(--color-border)] hover:bg-blue-500/10 hover:border-blue-500/30 hover:text-blue-400 transition-colors p-4 rounded-xl text-sm font-bold text-left group"
            >
              <div className="flex flex-col">
                <span>Khôi Phục (Import)</span>
                <span className="text-[10px] text-[var(--color-text-muted)] mt-0.5 group-hover:text-blue-400/70 font-normal">
                  Dùng tệp .json để ghi đè dữ liệu
                </span>
              </div>
              <Upload className="w-5 h-5 text-[var(--color-text-muted)] group-hover:text-blue-400" />
            </button>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept=".json"
              className="hidden"
            />

            {hasBrowserSnapshot && (
              <button
                onClick={() => {
                  const snapshot = readBrowserSnapshot();
                  if (snapshot) restore(readLegacyTrackerBackup(snapshot));
                }}
                className="flex items-center justify-between bg-[var(--color-app-bg)] border border-[var(--color-border)] hover:border-blue-500/50 transition-colors p-4 rounded-xl text-sm font-bold text-left"
              >
                <div className="flex flex-col">
                  <span>Nhập dữ liệu cũ từ trình duyệt</span>
                  <span className="text-[10px] text-[var(--color-text-muted)] mt-0.5 font-normal">
                    Chuyển lịch sử và thiết lập sang tài khoản này
                  </span>
                </div>
                <Upload className="w-5 h-5 text-[var(--color-text-muted)]" />
              </button>
            )}
          </div>
        </CardContent>
      </Card>

      {onSignOut && (
        <section aria-labelledby="settings-account-heading">
          <Card className="flex flex-wrap items-center justify-between gap-3">
            <h2
              id="settings-account-heading"
              className="text-lg font-semibold text-text-main"
            >
              Tài khoản
            </h2>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold text-red-400 transition-colors hover:border-red-400/30 hover:bg-red-400/10"
            >
              <LogOut aria-hidden="true" className="size-4" />
              Đăng xuất
            </button>
          </Card>
        </section>
      )}
    </div>
  );
}
