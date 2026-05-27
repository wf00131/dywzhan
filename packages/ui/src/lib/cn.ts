/**
 * `cn` — class-name merger.
 *
 * Combines `clsx` (conditional joins) with `tailwind-merge` (collapse
 * conflicting Tailwind utilities). Every shared component uses this so
 * caller-supplied `className` overrides reliably win.
 *
 * Example:
 *   cn('px-4 py-2', isActive && 'bg-aurora', className)
 *   // → 'py-2 bg-aurora <caller-className>' if caller passed 'px-6'
 */
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
