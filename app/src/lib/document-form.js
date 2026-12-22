// @ts-check
// What the forms of the logbook document can tell while the diver types (Benthic Desktop, task 2026-12-14-596), before anything is
// sent: the same rules as the main process (desktop/document-git.cjs cleanUrl and cleanBranch, desktop/document-webdav.cjs), which
// checks again and has the last word. Each answer is an error code of `document.errors`, '' when the text is valid.

/** @param {string} text @param {'git'|'webdav'} kind @returns {''|'BAD_ADDRESS'|'INSECURE_ADDRESS'} */
export function addressError(text, kind) {
  const typed = text.trim();
  let url;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(typed) ? typed : `https://${typed}`);
  } catch {
    return 'BAD_ADDRESS';
  }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || !url.hostname || /\s/.test(typed)) return 'BAD_ADDRESS';
  const local = ['localhost', '127.0.0.1'].includes(url.hostname);
  if (url.protocol === 'http:' && !local) return 'INSECURE_ADDRESS';
  // « carnet » alone is not a server; « https://nas:5001 » is one.
  if (!local && !url.hostname.includes('.') && !/^https:/i.test(typed)) return 'BAD_ADDRESS';
  if (kind === 'git' && (url.search || url.hash || url.pathname.length < 2)) return 'BAD_ADDRESS';
  return '';
}

/** @param {string} text @returns {''|'BAD_BRANCH'} */
export function branchError(text) {
  const branch = text.trim();
  return !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,199}$/.test(branch) || /\.\.|\/\/|\/$|\.$|\.lock(\/|$)|\/\./.test(branch) || branch === 'benthic' ? 'BAD_BRANCH' : '';
}

/**
 * « Plongée/Mon carnet.benthic »: its folder and its file. @param {string} text @returns {{ folder: string, fileName: string }}
 */
export function splitRemote(text) {
  const clean = text.trim().replace(/\\/g, '/').replace(/^\/+/, '');
  const at = clean.lastIndexOf('/');
  return { folder: at < 0 ? '' : clean.slice(0, at).replace(/\/+$/, ''), fileName: clean.slice(at + 1).trim() };
}

/** @param {string} folder @param {string} fileName */
export const joinRemote = (folder, fileName) => (folder ? `${folder}/${fileName}` : fileName);

/** @param {string} text @returns {''|'fileName'} */
export function remoteFileError(text) {
  const { folder, fileName } = splitRemote(text);
  if (!fileName || /^\.+$/.test(fileName) || /[:*?"<>|]/.test(fileName)) return 'fileName';
  return folder.split('/').some((part) => part === '..' || part === '.') ? 'fileName' : '';
}

/** A file name the server takes, from the logbook's name. @param {string} name */
export const remoteFileName = (name) => `${name.replace(/[\\/:*?"<>|]/g, '_').trim() || 'Benthic'}.benthic`;
