import { CHROME_THEMES, field, FLAVORS, formatError, isStatus } from './controller.ts';

function byId<T extends HTMLElement>(id: string, type: new () => T): T {
  const element = document.getElementById(id);

  if (!(element instanceof type)) {
    throw new Error(`popup.html has no ${type.name} #${id}`);
  }

  return element;
}

const title = byId('state-title', HTMLElement);
const description = byId('state-description', HTMLElement);
const errorText = byId('error', HTMLElement);
const refresh = byId('refresh', HTMLButtonElement);
const flavorPicker = byId('flavor', HTMLSelectElement);

function render(status: unknown): void {
  if (!isStatus(status)) {
    return;
  }

  const radio = document.querySelector(`input[value="${status.mode}"]`);

  if (radio instanceof HTMLInputElement) {
    radio.checked = true;
  }

  flavorPicker.value = status.flavor;

  const dark = CHROME_THEMES[status.flavor];
  const latte = CHROME_THEMES.latte;

  byId('dark-name', HTMLElement).textContent = `Always ${dark.name}`;

  const error = status.error ?? '';

  errorText.hidden = error === '';
  errorText.textContent = error;

  const detected = status.detected ?? null;

  byId('detected', HTMLElement).textContent =
    detected === null
      ? "Waiting for the browser's appearance setting."
      : `The browser reports ${detected} mode.`;

  const list = byId('theme-list', HTMLElement);

  list.replaceChildren();

  const shown = FLAVORS.filter(
    (flavor) =>
      flavor === 'latte' || flavor === status.flavor || status.themes?.[flavor]?.installed === true,
  );

  for (const flavor of shown) {
    const state = status.themes?.[flavor];
    const row = document.createElement('li');
    const label = document.createElement('span');
    const value = document.createElement('span');

    label.textContent = CHROME_THEMES[flavor].name;

    value.textContent =
      state?.installed !== true
        ? 'Not installed'
        : state.enabled
          ? 'Active'
          : state.ready
            ? 'Ready'
            : 'Preparing...';

    row.append(label, value);

    list.append(row);
  }

  if (status.stage === 'needs-themes') {
    const darkReady = status.themes?.[status.flavor]?.ready === true;
    const lightReady = status.themes?.latte?.ready === true;
    const starts = 'Switching starts when both themes are available.';

    title.textContent = darkReady
      ? `${dark.name} is ready`
      : lightReady
        ? `${latte.name} is ready`
        : 'Install both themes';

    description.textContent = darkReady
      ? `Now install ${latte.name} from the Chrome Web Store. ${starts}`
      : lightReady
        ? `Now install ${dark.name} from the Chrome Web Store. ${starts}`
        : `Install ${dark.name} from the Chrome Web Store. Wait for it to show "Ready" here, then install ${latte.name}.`;
  } else if (status.stage === 'waiting-appearance') {
    title.textContent = 'Detecting appearance';

    description.textContent =
      'Both themes are available. Waiting for the browser to report its appearance setting.';
  } else if (status.stage === 'error') {
    title.textContent = 'Please check the setup';

    description.textContent =
      'Click "Check again". If a theme is missing, reinstall it from the Chrome Web Store.';
  } else {
    const active = status.active ?? null;

    title.textContent =
      status.mode === 'auto' ? 'Automatic switching is on' : 'Manual appearance selected';

    description.textContent =
      active === null
        ? 'Applying the selected theme...'
        : `${CHROME_THEMES[active].name} is active.`;
  }
}

async function request(type: string, extra: Readonly<Record<string, string>> = {}): Promise<void> {
  refresh.disabled = true;

  try {
    const response: unknown = await chrome.runtime.sendMessage({ type, ...extra });

    if (field(response, 'ok') !== true) {
      const error = field(response, 'error');

      throw new Error(
        typeof error === 'string' && error !== ''
          ? error
          : 'The extension did not respond. Please try again.',
      );
    }

    render(field(response, 'status'));
  } catch (error) {
    title.textContent = 'Could not apply the change';

    errorText.textContent = formatError(error);

    errorText.hidden = false;
  } finally {
    refresh.disabled = false;
  }
}

byId('modes', HTMLFormElement).addEventListener('change', (event) => {
  const input = event.target;

  if (input instanceof HTMLInputElement && input.name === 'mode') {
    void request('mode:set', { mode: input.value });
  } else if (input instanceof HTMLSelectElement && input.name === 'flavor') {
    void request('flavor:set', { flavor: input.value });
  }
});

refresh.addEventListener('click', () => {
  void request('status:get');
});

chrome.storage.onChanged.addListener((changes, area) => {
  const change = changes['status'];

  if (area === 'local' && change) {
    render(change.newValue);
  }
});

void request('status:get');
