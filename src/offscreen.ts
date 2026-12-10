import { field } from './controller.ts';

const appearance = globalThis.matchMedia('(prefers-color-scheme: dark)');

function reportAppearance(): void {
  chrome.runtime
    .sendMessage({ type: 'appearance:changed', dark: appearance.matches })
    .catch((error: unknown) => {
      console.error('Catppuccin Auto Switch appearance report:', error);
    });
}

function answerAppearance(
  message: unknown,
  _sender: unknown,
  sendResponse: (response: { dark: boolean }) => void,
): void {
  if (field(message, 'type') === 'appearance:get') {
    sendResponse({ dark: appearance.matches });
  }
}

chrome.runtime.onMessage.addListener(answerAppearance);

appearance.addEventListener('change', reportAppearance);

reportAppearance();
