import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';

describe('App Auth & Demo Panel', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders FlowFarmaa login, demo disclaimer, and quick-fills demo credentials', () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/login']}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
    // The name appears in the sign-in header and on the brand panel.
    expect(screen.getAllByText('FlowFarmaa').length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByText(/All people, prescriptions, and stock in this app are fictional/i),
    ).toBeInTheDocument();

    const doctorPreset = screen.getByRole('button', { name: /Dr\. Andi Pratama/i });
    fireEvent.click(doctorPreset);

    expect(screen.getByLabelText(/Email address/i)).toHaveValue('doctor.andi@flowfarmaa.test');
    expect(screen.getByLabelText(/Password/i)).toHaveValue('DemoPass123!');
  });
});
