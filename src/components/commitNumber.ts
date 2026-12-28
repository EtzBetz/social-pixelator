/** Applies a number field on commit and shows the value that was actually accepted. */
export function commitNumber(event: Event, apply: (value: number) => void, current: () => number) {
  const input = event.target as HTMLInputElement
  if (Number.isFinite(input.valueAsNumber)) apply(input.valueAsNumber)
  input.value = String(current())
}
