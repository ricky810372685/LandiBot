let loadedKeySig = '';
let loadPromise: Promise<boolean> | null = null;

export function loadGoogleMapsSdk(apiKey: string, language: 'zh-CN' | 'en', baseUrl: string | null, force = false): Promise<boolean> {
  if (force) { loadedKeySig = ''; loadPromise = null; }
  const sig = `${apiKey.trim()}::${language}`;
  if (window.google?.maps && loadedKeySig === sig) {
    return Promise.resolve(true);
  }
  if (loadPromise && loadedKeySig === sig) {
    return loadPromise;
  }

  loadedKeySig = sig;
  loadPromise = new Promise<boolean>((resolve) => {
    const existing = document.getElementById('landibot-gmaps-sdk');
    if (existing) existing.remove();

    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };

    const prevAuthFail = window.gm_authFailure;
    window.gm_authFailure = () => {
      prevAuthFail?.();
      finish(false);
    };

    const script = document.createElement('script');
    script.id = 'landibot-gmaps-sdk';
    script.async = true;
    script.defer = true;
    script.referrerPolicy = 'origin';
    script.src = !apiKey && baseUrl !== null
      ? `${baseUrl}/api/v1/maps/sdk.js?language=${language}`
      : `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      apiKey.trim()
    )}&language=${encodeURIComponent(language)}&v=weekly`;
    script.onload = () => {
      finish(Boolean(window.google?.maps));
    };
    script.onerror = () => finish(false);

    window.setTimeout(() => {
      finish(false);
    }, 8000);

    document.head.appendChild(script);
  });

  return loadPromise;
}
