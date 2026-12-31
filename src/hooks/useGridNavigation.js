'use client';

import { useState } from 'react';

export default function useGridNavigation(positions, columns) {
  const [focused, setFocused] = useState(null);
  const active = positions.includes(focused) ? focused : positions[0];

  function onKeyDown(event) {
    const width = columns ?? getComputedStyle(event.currentTarget).gridTemplateColumns.split(' ').length;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -width, ArrowDown: width }[event.key];
    if (step === undefined && event.key !== 'Home' && event.key !== 'End') return;
    const current = Number(event.target.getAttribute('data-grid-position'));
    if (!positions.includes(current)) return;
    event.preventDefault();
    let next = event.key === 'Home' ? positions[0] : positions.at(-1);
    if (step !== undefined) {
      next = current + step;
      const rowStart = Math.floor(current / width) * width;
      const min = Math.abs(step) === 1 && width > 1 ? rowStart : 0;
      const max = Math.abs(step) === 1 && width > 1 ? rowStart + width - 1 : positions.at(-1);
      while (next >= min && next <= max && !positions.includes(next)) next += step;
      if (next < min || next > max) return;
    }
    event.currentTarget.querySelector(`[data-grid-position="${next}"]`)?.focus();
  }

  function tileProps(position) {
    return {
      'data-grid-position': position,
      tabIndex: position === active ? 0 : -1,
      onFocus: () => setFocused(position),
    };
  }

  return { onKeyDown, tileProps };
}
