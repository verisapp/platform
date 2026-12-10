// The landing page inlines its icon sprite (LandingSprite); inner pages use the file /assets/icons.svg.
// Both define the same ids, so an icon can point at either.

type Sprite = 'inline' | 'file';
const ref = (id: string, sprite: Sprite) => (sprite === 'inline' ? `#${id}` : `/assets/icons.svg#${id}`);

export function ChevronIcon({ sprite = 'file' }: { sprite?: Sprite }) {
  return <svg className="icon icon-chevron" aria-hidden="true"><use href={ref('i-chevron', sprite)} /></svg>;
}

export function CloseIcon() {
  return <svg className="icon" aria-hidden="true"><use href="#i-close" /></svg>;
}
