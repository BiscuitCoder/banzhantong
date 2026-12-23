import type { DownloadEntry } from './releases';

export interface DetectedDevice {
  id: 'macos-arm64' | 'macos-x64' | 'windows-x64';
  label: string;
}

export async function detectDevice(): Promise<DetectedDevice> {
  if (typeof navigator === 'undefined') {
    return { id: 'macos-arm64', label: 'macOS · Apple Silicon (M 系列)' };
  }

  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('win')) {
    return { id: 'windows-x64', label: 'Windows 64 位电脑' };
  }

  if (ua.includes('mac')) {
    // 1) Chromium User-Agent Client Hints
    const uaData = (navigator as Navigator & {
      userAgentData?: {
        getHighEntropyValues?: (hints: string[]) => Promise<{ architecture?: string }>;
      };
    }).userAgentData;
    if (uaData?.getHighEntropyValues) {
      try {
        const info = await uaData.getHighEntropyValues(['architecture']);
        const arch = (info.architecture || '').toLowerCase();
        if (arch.includes('arm')) {
          return { id: 'macos-arm64', label: 'macOS · Apple Silicon (M 系列)' };
        }
        if (arch.includes('x86')) {
          return { id: 'macos-x64', label: 'macOS · Intel 芯片' };
        }
      } catch {
        // Ignore and fall back to WebGL check
      }
    }

    // 2) WebGL renderer string (works in Safari & Firefox too)
    try {
      const canvas = document.createElement('canvas');
      const gl =
        canvas.getContext('webgl') ||
        (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
      if (gl) {
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        if (dbg) {
          const renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
          if (/apple\s*m\d|apple\s*gpu/i.test(renderer)) {
            return { id: 'macos-arm64', label: 'macOS · Apple Silicon (M 系列)' };
          }
          if (/intel/i.test(renderer)) {
            return { id: 'macos-x64', label: 'macOS · Intel 芯片' };
          }
        }
      }
    } catch {
      // Ignore
    }

    return { id: 'macos-arm64', label: 'macOS · Apple Silicon (M 系列)' };
  }

  return { id: 'windows-x64', label: 'Windows 64 位电脑' };
}

export function getDownloadTarget(item: DownloadEntry): {
  href: string;
  isLocal: boolean;
  filename?: string;
} {
  const isLocal = Boolean(item.sitePath && item.sizeBytes > 0);
  return {
    href: isLocal ? item.sitePath : item.githubUrl,
    isLocal,
    filename: isLocal ? item.filename : undefined,
  };
}
