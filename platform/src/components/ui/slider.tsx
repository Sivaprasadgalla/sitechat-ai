"use client";
import { Slider as SliderPrimitive } from "radix-ui";

type Props = { label: string; value: number; valueText: string; min: number; max: number; onChange: (value: number) => void };

export function Slider({ label, value, valueText, min, max, onChange }: Props) {
  return (
    <SliderPrimitive.Root value={[value]} min={min} max={max} step={1} onValueChange={([v]) => onChange(v!)} className="relative flex h-12 w-full touch-none select-none items-center">
      <SliderPrimitive.Track className="relative h-2.5 grow overflow-hidden rounded-full bg-ink/20"><SliderPrimitive.Range className="absolute h-full bg-ink" /></SliderPrimitive.Track>
      <SliderPrimitive.Thumb aria-label={label} aria-valuetext={valueText} className="block size-8 rounded-full border-3 border-ink bg-sun transition-shadow hover:ring-6 hover:ring-ink/15" />
    </SliderPrimitive.Root>
  );
}
