// @ts-check
// Sizes of the storage the account holds, in Mo and Go. One unit system for the quota and the use: 1 Go = 2^30 bytes,
// as the server counts (its quota is 10 GiB = 10 737 418 240 bytes, shown « 10 Go »; to-do #240).
import { t } from './i18n.js';
import { formatNumber } from './format.js';

const MB = 1024 * 1024;
const GB = 1024 * MB;

/**
 * "96 Mo", "1 Go", "18,4 Go": megabytes below 1 Go, gigabytes with one decimal when needed.
 * @param {number} bytes
 */
export function formatStorageSize(bytes) {
  if (bytes >= GB) {
    const rounded = Math.round((bytes / GB) * 10) / 10;
    return t('account.manage.sizeGb', { value: formatNumber(rounded, Number.isInteger(rounded) ? 0 : 1) });
  }
  return t('account.manage.sizeMb', { value: formatNumber(Math.max(0, Math.round(bytes / MB)), 0) });
}
