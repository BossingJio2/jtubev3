import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../App';

// Stub fetch and matchMedia for JSDOM test environment
globalThis.fetch = vi.fn(() =>
  Promise.resolve(
    new Response(JSON.stringify({ data: [], response: { docs: [] }, results: [] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  )
) as unknown as typeof fetch;

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

globalThis.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

describe('App root integration', () => {
  it('renders JTube navigation, search bar, and Home hero', async () => {
    render(<App />);
    expect(await screen.findByPlaceholderText(/Search videos, songs, artists/i)).toBeInTheDocument();
    expect(screen.getByText(/Your Media. Your Rhythm. Your Experience./i)).toBeInTheDocument();
  });
});
