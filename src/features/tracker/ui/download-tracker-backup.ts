import { showToast } from '../../../shared/lib/toast';
import { exportData } from '../model/data-management';

export function downloadTrackerBackup() {
  try {
    exportData();
    showToast('Đã tạo tệp sao lưu.');
  } catch {
    showToast('Không thể tạo tệp sao lưu. Vui lòng thử lại.', 'error');
  }
}
