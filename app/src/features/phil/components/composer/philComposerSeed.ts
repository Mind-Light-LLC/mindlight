/**
 * Words a card puts in Phil's composer without reaching its state. A staged
 * draft's "Edit draft" lives in the thread, and the composer is not its
 * ancestor, so the card fills the composer on screen the way typing does: the
 * value goes in through the element's own setter and an `input` event, which
 * the composer's controlled `onChange` reads like a keystroke. It then takes
 * focus with the caret at the end. Nothing is sent: the person finishes the
 * sentence and Phil re-drafts, with fresh citations, through the same governed
 * path as every other turn.
 *
 * The composer is found by its accessible name, "Message Phil", which both
 * composers (the standard field and the simple bar) carry.
 */
const COMPOSER = 'textarea[aria-label="Message Phil"]';

/** A composer that is hidden, inert or read-only never takes the text. */
function composerIsAvailable(el: HTMLTextAreaElement): boolean {
  return el.isConnected && !el.readOnly && !el.closest('[hidden], [inert], [aria-hidden="true"]');
}

/**
 * Put `text` in the Phil composer on screen and focus it. Returns false, and
 * changes nothing, when no composer can take it (a read-only thread).
 */
export function seedPhilComposer(text: string, root: ParentNode = document): boolean {
  const composer = Array.from(root.querySelectorAll<HTMLTextAreaElement>(COMPOSER)).find(
    composerIsAvailable,
  );
  if (!composer) return false;
  const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
  if (!setValue) return false;
  setValue.call(composer, text);
  composer.dispatchEvent(new Event('input', { bubbles: true }));
  composer.focus();
  composer.setSelectionRange(text.length, text.length);
  return true;
}
