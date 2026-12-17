// Native stacks slide; the View Transitions crossfade is web-only.
export function syncModalPath(_path: string): void {}

export function repatchModalRouter(): void {}

export function listenForModalCrossfade(): () => void {
  return () => {};
}
