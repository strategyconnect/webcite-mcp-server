import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { ToolFailure } from './errors.js';

/** Same ceiling the client accepts for a stored upload (upload_url responses). */
export const MAX_LOCAL_UPLOAD_BYTES = 100 * 1024 * 1024;

/**
 * Local upload_file paths come from the model, so a prompt-injected page could otherwise read any file on the
 * machine. Only files under WEBCITE_UPLOAD_ROOT (default: the server's working directory) are read, after
 * following symlinks, and the size is checked on the open handle before any bytes are read.
 */
export function uploadRoot(): string {
  return path.resolve(process.env.WEBCITE_UPLOAD_ROOT || process.cwd());
}

function within(base: string, target: string): boolean {
  const relative = path.relative(base, target);
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

export async function readUploadFile(filePath: string, root: string = uploadRoot()): Promise<Uint8Array> {
  const outside = () => new ToolFailure('invalid_argument',
    `file_path must be a file under ${root}. Set WEBCITE_UPLOAD_ROOT to allow another folder, or pass filename and file_base64.`);
  const realRoot = await fs.realpath(root);
  const requested = path.resolve(root, filePath);
  // A missing file keeps its usual error inside the root; outside it, the answer does not reveal existence.
  const realFile = await fs.realpath(requested).catch((error: unknown) => {
    throw within(root, requested) || within(realRoot, requested) ? error : outside();
  });
  if (!within(realRoot, realFile)) throw outside();
  const handle = await fs.open(realFile, 'r');
  try {
    const stat = await handle.stat();
    if (!stat.isFile()) throw outside();
    if (stat.size > MAX_LOCAL_UPLOAD_BYTES)
      throw new ToolFailure('invalid_argument', `file_path is ${stat.size} bytes; the upload limit is ${MAX_LOCAL_UPLOAD_BYTES} bytes`);
    return await handle.readFile();
  } finally {
    await handle.close();
  }
}
