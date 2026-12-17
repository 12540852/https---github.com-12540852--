import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../src/App';

// Mock EChartBox so jsdom doesn't need real Canvas / ResizeObserver sizing
vi.mock('../src/components/EChartBox', () => ({
  EChartBox: () => <div data-testid="echart-mock" />,
}));

describe('WealthNote UI Integration Flows', () => {
  beforeEach(() => {
    localStorage.clear();
    window.location.hash = '#/';
  });

  it('logs in via Local Sample Mode, opens Quick Add modal, and records an expense in <= 3 clicks', async () => {
    render(<App />);

    // 1. Login page with PDPA consent
    expect(screen.getByText(/《個人資料保護法》告知事項/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /以示範資料快速體驗/ }));

    // 2. Dashboard loads with 4 cards
    await waitFor(() => {
      expect(screen.getByText('資產總覽')).toBeInTheDocument();
    });
    expect(screen.getByText('淨資產（TWD）')).toBeInTheDocument();

    // 3. Click 1: open global '+' Quick Add modal
    fireEvent.click(screen.getByRole('button', { name: '快速記帳' }));
    const amountInput = await screen.findByPlaceholderText('0');

    // Type amount (2 required fields: amount + category; category is preselected or 1 click)
    fireEvent.change(amountInput, { target: { value: '185' } });
    // Click 2: select category 飲食
    fireEvent.click(screen.getByRole('button', { name: /飲食/ }));
    // Click 3: save
    fireEvent.click(screen.getByRole('button', { name: '儲存記帳' }));

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: '儲存記帳' })).not.toBeInTheDocument();
    });
  });
});
