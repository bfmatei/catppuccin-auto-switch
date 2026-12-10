export type Variant = 'dark' | 'light';
export type Mode = 'auto' | 'light' | 'dark';
export type Flavor = 'latte' | 'frappe' | 'macchiato' | 'mocha';
export type DarkFlavor = Exclude<Flavor, 'latte'>;
export type Stage = 'needs-themes' | 'waiting-appearance' | 'ready' | 'error';

export interface ExtensionInfo {
  readonly id: string;
  readonly name: string;
  readonly type: string;
  readonly enabled: boolean;
}

export interface Management {
  getAll(): Promise<ExtensionInfo[]>;
  setEnabled(id: string, enabled: boolean): Promise<void>;
}

interface ThemeState {
  readonly installed: boolean;
  readonly enabled: boolean;
  readonly ready: boolean;
}

export interface Status {
  mode: Mode;
  flavor: DarkFlavor;
  stage: Stage;
  detected?: Variant | null;
  themes?: Partial<Record<Flavor, ThemeState>>;
  active?: Flavor | null;
  error: string | null;
}

export type Route =
  | { readonly action: 'ignore' }
  | { readonly action: 'reject'; readonly error: string }
  | { readonly action: 'appearance'; readonly dark: boolean }
  | { readonly action: 'status' }
  | { readonly action: 'mode'; readonly mode: Mode }
  | { readonly action: 'flavor'; readonly flavor: DarkFlavor };

export const CHROME_THEMES = {
  latte: { id: 'jhjnalhegpceacdhbplhnakmkdliaddd', name: 'Catppuccin Latte' },
  frappe: { id: 'olhelnoplefjdmncknfphenjclimckaf', name: 'Catppuccin Frappé' },
  macchiato: { id: 'cmpdlhmnmjhihmcfnigoememnffkimlk', name: 'Catppuccin Macchiato' },
  mocha: { id: 'bkkmolkhemgaeaeggcmfbghljjjoofoh', name: 'Catppuccin Mocha' },
} as const;

const DARK_FLAVORS: readonly DarkFlavor[] = ['frappe', 'macchiato', 'mocha'];
export const FLAVORS: readonly Flavor[] = ['latte', ...DARK_FLAVORS];

const managedIds: ReadonlySet<string> = new Set(FLAVORS.map((flavor) => CHROME_THEMES[flavor].id));

export function variantOf(flavor: Flavor): Variant {
  return flavor === 'latte' ? 'light' : 'dark';
}

export function toolbarIcon(variant: Variant | null | undefined): Record<string, string> {
  return {
    '16': `icons/${variant ?? 'light'}-16.png`,
    '32': `icons/${variant ?? 'light'}-32.png`,
  };
}

export function isMode(value: unknown): value is Mode {
  return value === 'auto' || value === 'light' || value === 'dark';
}

export function isDarkFlavor(value: unknown): value is DarkFlavor {
  return DARK_FLAVORS.some((flavor) => flavor === value);
}

export function field(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null ? Reflect.get(value, key) : undefined;
}

export function formatError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function isStatus(value: unknown): value is Status {
  return (
    isMode(field(value, 'mode')) &&
    isDarkFlavor(field(value, 'flavor')) &&
    typeof field(value, 'stage') === 'string'
  );
}

export function isManagedTheme(info: ExtensionInfo | undefined): boolean {
  return info?.type === 'theme' && managedIds.has(info.id);
}

export function isManagedId(id: string): boolean {
  return managedIds.has(id);
}

export function routeMessage(message: unknown): Route {
  switch (field(message, 'type')) {
    case 'appearance:changed': {
      const dark = field(message, 'dark');

      return typeof dark === 'boolean'
        ? { action: 'appearance', dark }
        : { action: 'reject', error: 'Invalid appearance message.' };
    }

    case 'status:get':
      return { action: 'status' };

    case 'mode:set': {
      const mode = field(message, 'mode');

      return isMode(mode)
        ? { action: 'mode', mode }
        : { action: 'reject', error: 'Unknown appearance mode.' };
    }

    case 'flavor:set': {
      const flavor = field(message, 'flavor');

      return isDarkFlavor(flavor)
        ? { action: 'flavor', flavor }
        : { action: 'reject', error: 'Unknown dark flavour.' };
    }

    default:
      return { action: 'ignore' };
  }
}

function createReinstallError(name: string, cause?: unknown): Error {
  return new Error(`Could not switch ${name}. Reinstall it from the Chrome Web Store.`, { cause });
}

export class ThemeController {
  private readonly management: Management;
  private readonly storeParked: (parkedIds: string[]) => Promise<void>;
  private readonly parked: Set<string>;
  private readonly expectedEnabled = new Map<string, number>();

  constructor(
    management: Management,
    storeParked: (parkedIds: string[]) => Promise<void>,
    parkedIds: readonly string[] = [],
  ) {
    this.management = management;
    this.storeParked = storeParked;
    this.parked = new Set(parkedIds.filter((id) => managedIds.has(id)));
  }

  async observeEnabled(info: ExtensionInfo): Promise<void> {
    if (!isManagedTheme(info)) {
      return;
    }

    const expected = this.expectedEnabled.get(info.id) ?? 0;

    if (expected > 0) {
      this.expectedEnabled.set(info.id, expected - 1);
    } else {
      this.parked.delete(info.id);
    }

    await this.store();
  }

  async forget(id: string): Promise<void> {
    if (!managedIds.has(id)) {
      return;
    }

    this.parked.delete(id);
    this.expectedEnabled.delete(id);

    await this.store();
  }

  private async store(): Promise<void> {
    await this.storeParked([...this.parked]);
  }

  private async read(): Promise<Map<string, ExtensionInfo>> {
    const all = await this.management.getAll();

    return new Map(all.filter(isManagedTheme).map((info) => [info.id, info]));
  }

  private async park(info: ExtensionInfo): Promise<void> {
    if (!info.enabled) {
      return;
    }

    try {
      await this.management.setEnabled(info.id, false);
    } catch (error) {
      console.error('Theme parking failed:', error);

      throw createReinstallError(info.name, error);
    }

    this.parked.add(info.id);

    await this.store();
  }

  private async enable(info: ExtensionInfo): Promise<void> {
    this.parked.delete(info.id);

    await this.store();

    this.expectedEnabled.set(info.id, (this.expectedEnabled.get(info.id) ?? 0) + 1);

    try {
      await this.management.setEnabled(info.id, true);
    } catch (error) {
      this.expectedEnabled.set(info.id, Math.max(0, (this.expectedEnabled.get(info.id) ?? 0) - 1));

      console.error('Theme activation failed:', error);

      throw createReinstallError(info.name, error);
    }
  }

  private snapshot(
    found: ReadonlyMap<string, ExtensionInfo>,
    mode: Mode,
    flavor: DarkFlavor,
    dark: boolean | null,
    stage: Stage,
  ): Status {
    const state = (theme: Flavor): ThemeState => {
      const { id } = CHROME_THEMES[theme];
      const info = found.get(id);

      return {
        installed: info !== undefined,
        enabled: info?.enabled === true,
        ready: info !== undefined && (info.enabled || this.parked.has(id)),
      };
    };

    return {
      mode,
      flavor,
      detected: dark === null ? null : dark ? 'dark' : 'light',
      stage,
      themes: {
        latte: state('latte'),
        frappe: state('frappe'),
        macchiato: state('macchiato'),
        mocha: state('mocha'),
      },
      active: FLAVORS.find((theme) => found.get(CHROME_THEMES[theme].id)?.enabled === true) ?? null,
      error: null,
    };
  }

  async reconcile(mode: Mode, flavor: DarkFlavor, dark: boolean | null): Promise<Status> {
    let found = await this.read();

    for (const id of this.parked) {
      if (!found.has(id)) {
        this.parked.delete(id);
      }
    }

    const untrusted = [...found.values()].filter(
      (info) => !info.enabled && !this.parked.has(info.id),
    );

    if (untrusted.length > 0) {
      for (const info of found.values()) {
        await this.park(info);
      }

      for (const info of untrusted) {
        await this.enable(info);

        const current = (await this.read()).get(info.id);

        if (!current) {
          throw createReinstallError(info.name);
        }

        await this.park(current);
      }

      found = await this.read();
    }

    if (!found.has(CHROME_THEMES.latte.id) || !found.has(CHROME_THEMES[flavor].id)) {
      for (const info of found.values()) {
        await this.park(info);
      }

      await this.store();

      return this.snapshot(await this.read(), mode, flavor, dark, 'needs-themes');
    }

    if (mode === 'auto' && dark === null) {
      return this.snapshot(found, mode, flavor, dark, 'waiting-appearance');
    }

    const variant = mode === 'auto' ? (dark === true ? 'dark' : 'light') : mode;
    const desired = variant === 'dark' ? flavor : 'latte';
    const targetId = CHROME_THEMES[desired].id;

    for (const info of found.values()) {
      if (info.id !== targetId) {
        await this.park(info);
      }
    }

    found = await this.read();

    const target = found.get(targetId);

    if (!target) {
      throw createReinstallError(CHROME_THEMES[desired].name);
    }

    if (!target.enabled) {
      await this.enable(target);
    }

    return this.snapshot(await this.read(), mode, flavor, dark, 'ready');
  }
}
