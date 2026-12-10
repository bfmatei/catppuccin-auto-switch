import {
  field,
  formatError,
  isDarkFlavor,
  isManagedId,
  isManagedTheme,
  isMode,
  isStatus,
  routeMessage,
  ThemeController,
  toolbarIcon,
  variantOf,
} from './controller.ts';
import type { DarkFlavor, Mode, Route, Status, Variant } from './controller.ts';

const OFFSCREEN_URL = chrome.runtime.getURL('offscreen.html');
const RECHECK_ALARM = 'appearance-recheck';
const RECHECK_MINUTES = 0.5;

let mode: Mode = 'auto';
let flavor: DarkFlavor = 'mocha';
let dark: boolean | null = null;
let status: Status | null = null;
let offscreenCreation: Promise<void> | null = null;
let sensorError: string | null = null;
let shownIcon: Variant | null | undefined;
let passes: Promise<void> = Promise.resolve();

function stringList(value: unknown): string[] {
  const items: unknown[] = Array.isArray(value) ? value : [];

  return items.filter((item) => typeof item === 'string');
}

function remember(detected: boolean): void {
  dark = detected;

  void chrome.storage.session.set({ dark: detected });
}

const ready = Promise.all([
  chrome.storage.local.get(['mode', 'flavor', 'parkedIds', 'status']),
  chrome.storage.session.get('dark'),
]).then(([saved, session]) => {
  const savedDark = session['dark'];

  if (typeof savedDark === 'boolean' && dark === null) {
    dark = savedDark;
  }

  const savedMode = saved['mode'];

  if (isMode(savedMode)) {
    mode = savedMode;
  }

  const savedFlavor = saved['flavor'];

  if (isDarkFlavor(savedFlavor)) {
    flavor = savedFlavor;
  }

  const savedStatus = saved['status'];

  status = isStatus(savedStatus) ? savedStatus : null;

  return new ThemeController(
    chrome.management,
    (parkedIds) => chrome.storage.local.set({ parkedIds }),
    stringList(saved['parkedIds']),
  );
});

async function publish(next: Status): Promise<void> {
  status = next;

  await chrome.storage.local.set({ status });

  const active = next.active ?? null;
  const variant = active === null ? null : variantOf(active);

  if (variant !== shownIcon) {
    shownIcon = variant;

    await chrome.action.setIcon({ path: toolbarIcon(variant) });
  }
}

async function reportError(error: unknown): Promise<void> {
  console.error('Catppuccin Auto Switch:', error);

  await publish({ ...status, mode, flavor, stage: 'error', error: formatError(error) });
}

async function pass(): Promise<void> {
  try {
    const controller = await ready;
    const next = await controller.reconcile(mode, flavor, dark);

    if (sensorError !== null && mode === 'auto' && next.stage !== 'needs-themes') {
      next.stage = 'error';
      next.error = sensorError;
    }

    await publish(next);
  } catch (error) {
    await reportError(error);
  }
}

function reconcile(): Promise<void> {
  passes = passes.then(pass, pass);

  return passes;
}

function queueEvent(): void {
  void reconcile().catch(reportError);
}

async function ensureOffscreen(): Promise<void> {
  if (offscreenCreation) {
    return offscreenCreation;
  }

  offscreenCreation = (async () => {
    const contexts = await chrome.runtime.getContexts({
      contextTypes: ['OFFSCREEN_DOCUMENT'],
      documentUrls: [OFFSCREEN_URL],
    });

    if (contexts.length === 0) {
      await chrome.offscreen.createDocument({
        url: 'offscreen.html',
        reasons: ['MATCH_MEDIA'],
        justification: 'Monitors the appearance setting to switch between the Catppuccin themes.',
      });
    }

    const reply: unknown = await chrome.runtime.sendMessage({ type: 'appearance:get' });
    const answered = field(reply, 'dark');

    if (typeof answered !== 'boolean') {
      throw new Error(
        'The browser did not report its appearance setting. Reopen the extension to try again.',
      );
    }

    remember(answered);

    sensorError = null;
  })().finally(() => {
    offscreenCreation = null;
  });

  return offscreenCreation;
}

async function senseAppearance(): Promise<void> {
  try {
    await ensureOffscreen();
  } catch (error) {
    sensorError = formatError(error);

    console.error('Catppuccin Auto Switch appearance detection:', error);
  }
}

async function bootstrap(): Promise<void> {
  await ready;

  if (dark === null) {
    await reconcile();
  }

  await senseAppearance();

  if ((await chrome.alarms.get(RECHECK_ALARM)) === undefined) {
    await chrome.alarms.create(RECHECK_ALARM, { periodInMinutes: RECHECK_MINUTES });
  }

  await reconcile();
}

function start(): void {
  void bootstrap().catch(reportError);
}

async function recheckAppearance(): Promise<void> {
  await ready;

  if (mode !== 'auto') {
    return;
  }

  const before = { dark, sensorError };

  await senseAppearance();

  if (dark !== before.dark || sensorError !== before.sensorError) {
    await reconcile();
  }
}

async function observe(change: (controller: ThemeController) => Promise<void>): Promise<void> {
  try {
    await change(await ready);
  } catch (error) {
    await reportError(error);
  }

  queueEvent();
}

async function answerPopup(route: Route, sendResponse: (response: unknown) => void): Promise<void> {
  try {
    await ready;

    if (route.action === 'mode') {
      mode = route.mode;

      await chrome.storage.local.set({ mode });
    }

    if (route.action === 'flavor') {
      flavor = route.flavor;

      await chrome.storage.local.set({ flavor });
    }

    await bootstrap();

    sendResponse({ ok: true, status });
  } catch (error) {
    void reportError(error);

    sendResponse({ ok: false, error: formatError(error) });
  }
}

function onMessage(
  message: unknown,
  _sender: unknown,
  sendResponse: (response: unknown) => void,
): boolean {
  const route = routeMessage(message);

  switch (route.action) {
    case 'ignore':
      return false;

    case 'reject':
      sendResponse({ ok: false, error: route.error });

      return false;

    case 'appearance':
      remember(route.dark);

      sensorError = null;

      queueEvent();

      sendResponse({ ok: true });

      return false;

    case 'flavor':
    case 'mode':
    case 'status':
      break;
  }

  void answerPopup(route, sendResponse);

  return true;
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === RECHECK_ALARM) {
    void recheckAppearance().catch(reportError);
  }
});

chrome.windows.onFocusChanged.addListener((windowId) => {
  if (windowId !== chrome.windows.WINDOW_ID_NONE) {
    void recheckAppearance().catch(reportError);
  }
});

chrome.management.onInstalled.addListener((info) => {
  if (isManagedTheme(info)) {
    void observe((controller) => controller.forget(info.id));
  }
});

chrome.management.onEnabled.addListener((info) => {
  if (isManagedTheme(info)) {
    void observe((controller) => controller.observeEnabled(info));
  }
});

chrome.management.onDisabled.addListener((info) => {
  if (isManagedTheme(info)) {
    queueEvent();
  }
});

chrome.management.onUninstalled.addListener((id) => {
  if (isManagedId(id)) {
    void observe((controller) => controller.forget(id));
  }
});

chrome.runtime.onMessage.addListener(onMessage);

chrome.runtime.onInstalled.addListener(start);

chrome.runtime.onStartup.addListener(start);

start();
