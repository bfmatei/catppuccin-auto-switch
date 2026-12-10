import { describe, expect, spyOn, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  CHROME_THEMES,
  field,
  FLAVORS,
  routeMessage,
  ThemeController,
  toolbarIcon,
  variantOf,
} from '../src/controller.ts';
import type { ExtensionInfo, Management } from '../src/controller.ts';

const MANIFEST = join(import.meta.dir, '..', 'src', 'manifest.json');
const LATTE = CHROME_THEMES.latte.id;
const FRAPPE = CHROME_THEMES.frappe.id;
const MACCHIATO = CHROME_THEMES.macchiato.id;
const MOCHA = CHROME_THEMES.mocha.id;
const MANAGED = FLAVORS.map((flavor) => CHROME_THEMES[flavor].id);

interface Fake {
  readonly management: Management;
  readonly enabled: (id: string) => boolean;
  readonly remove: (id: string) => void;
  readonly install: (id: string) => void;
  readonly info: (id: string) => ExtensionInfo;
  readonly calls: string[];
  readonly failing: Set<string>;
}

function nameOf(id: string): string {
  return (
    FLAVORS.map((flavor) => CHROME_THEMES[flavor]).find((theme) => theme.id === id)?.name ?? id
  );
}

function createFake(enabled: Readonly<Record<string, boolean>>): Fake {
  const extensions = new Map<string, ExtensionInfo>(
    Object.entries(enabled).map(([id, on]) => [
      id,
      { id, name: nameOf(id), type: id === 'other' ? 'extension' : 'theme', enabled: on },
    ]),
  );
  const calls: string[] = [];
  const failing = new Set<string>();

  function known(id: string): ExtensionInfo {
    const info = extensions.get(id);

    if (info === undefined) {
      throw new Error(`unknown extension ${id}`);
    }

    return info;
  }

  return {
    management: {
      getAll: () => Promise.resolve([...extensions.values()]),
      setEnabled: (id, on) => {
        if (failing.has(id)) {
          return Promise.reject(new Error('Chrome refused'));
        }

        const info = known(id);

        calls.push(`${id} ${on ? 'on' : 'off'}`);
        extensions.set(id, { ...info, enabled: on });

        const active = MANAGED.filter((theme) => extensions.get(theme)?.enabled === true);

        expect(active.length, 'two themes are enabled').toBeLessThanOrEqual(1);

        return Promise.resolve();
      },
    },
    enabled: (id) => extensions.get(id)?.enabled === true,
    remove: (id) => {
      extensions.delete(id);
    },
    install: (id) => {
      for (const [other, info] of extensions) {
        if (info.type === 'theme' && info.enabled) {
          extensions.delete(other);
        }
      }

      extensions.set(id, { id, name: nameOf(id), type: 'theme', enabled: true });
    },
    info: known,
    calls,
    failing,
  };
}

function createThemes(
  fake: Fake,
  parked: readonly string[] = [],
): { themes: ThemeController; stored: string[][] } {
  const stored: string[][] = [];

  const themes = new ThemeController(
    fake.management,
    (ids) => {
      stored.push(ids.toSorted());

      return Promise.resolve();
    },
    parked,
  );

  return { themes, stored };
}

function failureMessage(run: Promise<unknown>): Promise<string> {
  return run.then(
    () => '',
    (error: unknown) => (error instanceof Error ? error.message : ''),
  );
}

describe('the parked themes', () => {
  test('repair a disabled theme never parked: enabled, then parked, before the target is enabled', async () => {
    const fake = createFake({ [MOCHA]: true, [LATTE]: false });
    const { themes, stored } = createThemes(fake);

    const status = await themes.reconcile('dark', 'mocha', null);

    expect(status.stage).toEqual('ready');
    expect(fake.calls).toEqual([`${MOCHA} off`, `${LATTE} on`, `${LATTE} off`, `${MOCHA} on`]);
    expect(stored.at(-1)).toEqual([LATTE]);
  });

  test("are not unparked by the controller's own enable event, but are by another's", async () => {
    const fake = createFake({ [MOCHA]: true, [LATTE]: false });
    const { themes, stored } = createThemes(fake);

    await themes.reconcile('dark', 'mocha', null);
    await themes.observeEnabled({ ...fake.info(LATTE), enabled: true });
    await themes.observeEnabled({ ...fake.info(MOCHA), enabled: true });

    expect(stored.at(-1)).toEqual([LATTE]);

    await themes.observeEnabled({ ...fake.info(LATTE), enabled: true });

    expect(stored.at(-1)).toEqual([]);
  });

  test('forget a removed theme', async () => {
    const fake = createFake({ [MOCHA]: false, [LATTE]: false });
    const { themes, stored } = createThemes(fake, [MOCHA, LATTE, 'not-ours']);

    await themes.forget(LATTE);
    await themes.forget('not-ours');

    expect(stored.at(-1)).toEqual([MOCHA]);
  });

  test('report a theme Chrome will not enable, and expect no enable event from it', async () => {
    const fake = createFake({ [MOCHA]: false, [LATTE]: false });
    const { themes, stored } = createThemes(fake, [MOCHA, LATTE]);
    const logged = spyOn(console, 'error').mockImplementation(() => undefined);

    fake.failing.add(MOCHA);

    try {
      expect(await failureMessage(themes.reconcile('dark', 'mocha', null))).toEqual(
        'Could not switch Catppuccin Mocha. Reinstall it from the Chrome Web Store.',
      );
      expect(logged.mock.calls[0]?.[0]).toEqual('Theme activation failed:');
    } finally {
      logged.mockRestore();
    }

    await themes.observeEnabled({ ...fake.info(LATTE), enabled: true });

    expect(stored.at(-1)).toEqual([]);
  });

  test('report a theme Chrome will not park', async () => {
    const fake = createFake({ [MOCHA]: true, [LATTE]: false });
    const { themes } = createThemes(fake, [LATTE]);
    const logged = spyOn(console, 'error').mockImplementation(() => undefined);

    fake.failing.add(MOCHA);

    try {
      expect(await failureMessage(themes.reconcile('light', 'mocha', null))).toEqual(
        'Could not switch Catppuccin Mocha. Reinstall it from the Chrome Web Store.',
      );
      expect(logged.mock.calls[0]?.[0]).toEqual('Theme parking failed:');
    } finally {
      logged.mockRestore();
    }

    expect([fake.enabled(MOCHA), fake.enabled(LATTE)]).toEqual([true, false]);
  });
});

describe('the message router', () => {
  test('routes each message by its type', () => {
    expect(routeMessage({ type: 'appearance:changed', dark: true })).toEqual({
      action: 'appearance',
      dark: true,
    });
    expect(routeMessage({ type: 'status:get' })).toEqual({ action: 'status' });
    expect(routeMessage({ type: 'mode:set', mode: 'light' })).toEqual({
      action: 'mode',
      mode: 'light',
    });
    expect(routeMessage({ type: 'flavor:set', flavor: 'frappe' })).toEqual({
      action: 'flavor',
      flavor: 'frappe',
    });
  });

  test('ignores what is not a message for it', () => {
    expect(routeMessage('status:get')).toEqual({ action: 'ignore' });
    expect(routeMessage(null)).toEqual({ action: 'ignore' });
    expect(routeMessage({ type: 'appearance:get' })).toEqual({ action: 'ignore' });
  });

  test('rejects a malformed appearance, mode or dark flavour', () => {
    expect(routeMessage({ type: 'appearance:changed' })).toEqual({
      action: 'reject',
      error: 'Invalid appearance message.',
    });
    expect(routeMessage({ type: 'mode:set', mode: 'sepia' })).toEqual({
      action: 'reject',
      error: 'Unknown appearance mode.',
    });
    expect(routeMessage({ type: 'flavor:set', flavor: 'latte' })).toEqual({
      action: 'reject',
      error: 'Unknown dark flavour.',
    });
  });
});

describe('the auto-switch controller', () => {
  test('switches to the theme the appearance asks for', async () => {
    const fake = createFake({ [MOCHA]: true, [LATTE]: false, other: true });
    const { themes } = createThemes(fake, ['not-a-managed-theme']);

    const light = await themes.reconcile('auto', 'mocha', false);

    expect([light.stage, light.active]).toEqual(['ready', 'latte']);
    expect([fake.enabled(LATTE), fake.enabled(MOCHA), fake.enabled('other')]).toEqual([
      true,
      false,
      true,
    ]);

    const dark = await themes.reconcile('dark', 'mocha', null);

    expect(dark.active).toEqual('mocha');
    expect([fake.enabled(MOCHA), fake.enabled(LATTE)]).toEqual([true, false]);
  });

  test('waits for the appearance in auto mode', async () => {
    const fake = createFake({ [MOCHA]: true, [LATTE]: false });
    const { themes } = createThemes(fake);

    const status = await themes.reconcile('auto', 'mocha', null);

    expect([status.stage, status.detected]).toEqual(['waiting-appearance', null]);
  });

  test('keeps the first theme ready until the second is loaded', async () => {
    const fake = createFake({ [MOCHA]: true });
    const { themes } = createThemes(fake);

    const status = await themes.reconcile('auto', 'mocha', true);

    expect(status.stage).toEqual('needs-themes');
    expect(status.themes?.mocha).toEqual({ installed: true, enabled: false, ready: true });
    expect(status.themes?.latte?.installed).toEqual(false);
  });
});

describe('the dark flavour', () => {
  test('is the one chosen, the other dark flavours kept parked', async () => {
    const fake = createFake({ [LATTE]: false, [MOCHA]: true, [FRAPPE]: false });
    const { themes } = createThemes(fake, [LATTE, FRAPPE]);

    const dark = await themes.reconcile('dark', 'frappe', null);

    expect([dark.stage, dark.active]).toEqual(['ready', 'frappe']);
    expect(fake.calls).toEqual([`${MOCHA} off`, `${FRAPPE} on`]);
    expect(dark.themes?.mocha).toEqual({ installed: true, enabled: false, ready: true });

    const light = await themes.reconcile('auto', 'frappe', false);

    expect(light.active).toEqual('latte');
  });

  test('not installed parks the themes in use, so they survive its arrival', async () => {
    const fake = createFake({ [LATTE]: false, [MOCHA]: true });
    const { themes } = createThemes(fake, [LATTE]);

    const waiting = await themes.reconcile('dark', 'macchiato', null);

    expect([waiting.stage, waiting.themes?.macchiato?.installed]).toEqual(['needs-themes', false]);
    expect([fake.enabled(MOCHA), fake.enabled(LATTE)]).toEqual([false, false]);

    fake.install(MACCHIATO);

    const status = await themes.reconcile('dark', 'macchiato', null);

    expect([status.stage, status.active]).toEqual(['ready', 'macchiato']);
    expect([status.themes?.mocha?.ready, status.themes?.latte?.ready]).toEqual([true, true]);
  });
});

describe('the toolbar icon', () => {
  test("is the active theme's, the light one until one is, as manifest.json names it", () => {
    const manifest: unknown = JSON.parse(readFileSync(MANIFEST, 'utf8'));

    expect(field(field(manifest, 'action'), 'default_icon')).toEqual(toolbarIcon(null));
    expect(toolbarIcon('dark')).toEqual({ '16': 'icons/dark-16.png', '32': 'icons/dark-32.png' });
    expect(toolbarIcon(undefined)).toEqual(toolbarIcon('light'));
  });

  test('is the dark one for every flavour but Latte', () => {
    expect(FLAVORS.map((flavor) => variantOf(flavor))).toEqual(['light', 'dark', 'dark', 'dark']);
  });
});
