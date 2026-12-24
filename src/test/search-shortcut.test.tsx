import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useSearchShortcut } from '@/components/navigation/search-shortcut';

function Search({ open }: { open: () => void }) {
  useSearchShortcut(open);
  return <input aria-label="Query" />;
}
afterEach(cleanup);
it.each(['library', 'television', 'radio', 'games'])('opens the current %s search with Control K or Meta K', () => {
  const open = vi.fn();
  render(<Search open={open} />);
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  fireEvent.keyDown(window, { key: 'k', metaKey: true });
  expect(open).toHaveBeenCalledTimes(2);
});
it('does not hijack slash while typing, but allows Control K', () => {
  const open = vi.fn();
  render(<Search open={open} />);
  const input = screen.getByRole('textbox', { name: 'Query' });
  fireEvent.keyDown(input, { key: '/' });
  expect(open).not.toHaveBeenCalled();
  fireEvent.keyDown(input, { key: 'k', ctrlKey: true });
  expect(open).toHaveBeenCalledOnce();
});
it('removes the outgoing search listener on unmount', () => {
  const outgoing = vi.fn();
  const incoming = vi.fn();
  const view = render(<Search open={outgoing} />);
  view.unmount();
  render(<Search open={incoming} />);
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  expect(outgoing).not.toHaveBeenCalled();
  expect(incoming).toHaveBeenCalledOnce();
});