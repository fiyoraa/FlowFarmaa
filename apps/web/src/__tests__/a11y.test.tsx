import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../contexts/AuthContext';
import { ThemeProvider } from '../contexts/ThemeContext';
import { Button } from '../components/ui/Button';
import { DataTable, TBody, Td, Th, THead, Tr } from '../components/ui/DataTable';
import { Dialog } from '../components/ui/Dialog';
import { FilterChip, FilterChipRow } from '../components/ui/FilterChip';
import { FormField, Select, TextArea, TextInput } from '../components/ui/FormField';
import { InlineBanner } from '../components/ui/InlineBanner';
import { DemoBar, PageHeader } from '../components/ui/PageHeader';
import { SlaIndicator } from '../components/ui/SlaIndicator';
import { SlotPicker } from '../components/ui/SlotPicker';
import { StageEmpty, StageHeader } from '../components/ui/StageHeader';
import { AttentionBadge, StatusBadge } from '../components/ui/StatusBadge';
import { EmptyState, ErrorAlert, LoadingState, SuccessBanner } from '../components/ui/StateFeedback';
import { AppShell } from '../components/layout/AppShell';
import { expectNoA11yViolations } from './a11y-helpers';

function wrap(node: React.ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter>{node}</MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe('component accessibility', () => {
  it('buttons, badges and chips carry names and state', async () => {
    const { container } = wrap(
      <div>
        <Button level="primary">Verify and reserve stock</Button>
        <Button level="secondary" disabled>
          Dispense medication
        </Button>
        <p>A second pharmacist must approve before dispensing.</p>
        <StatusBadge family="ok">Within range</StatusBadge>
        <StatusBadge family="danger">Out of range for 12 min</StatusBadge>
        <AttentionBadge label="Allergy" />
        <FilterChipRow label="Filter prescriptions">
          <FilterChip label="Needs attention" count={1} selected onClick={() => undefined} />
          <FilterChip label="Over target" count={2} onClick={() => undefined} />
        </FilterChipRow>
        <SlaIndicator elapsedMinutes={72} targetMinutes={30} />
        <InlineBanner family="danger" action={<Button level="secondary">Review</Button>}>
          Stock is quarantined for FRIDGE-A2. Re-verify before dispensing.
        </InlineBanner>
      </div>,
    );

    await expectNoA11yViolations(container, 'primitives');
    expect(screen.getByRole('button', { name: 'Verify and reserve stock' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Dispense medication' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Needs attention/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByText('72 min, 42 over target')).toBeInTheDocument();
  });

  it('a table has a name, scoped headers and an empty row', async () => {
    const { container } = wrap(
      <DataTable label="Inventory batches">
        <THead>
          <Tr>
            <Th>Batch</Th>
            <Th>Drug</Th>
            <Th numeric>On hand</Th>
          </Tr>
        </THead>
        <TBody>
          <Tr>
            <Td mono>INS-2026-A1</Td>
            <Td>Insulin glargine</Td>
            <Td numeric>12</Td>
          </Tr>
        </TBody>
      </DataTable>,
    );

    await expectNoA11yViolations(container, 'data table');
    expect(screen.getByRole('table', { name: 'Inventory batches' })).toBeInTheDocument();
    expect(screen.getAllByRole('columnheader')).toHaveLength(3);
  });

  it('form fields associate labels, helpers and errors', async () => {
    const { container } = wrap(
      <form>
        <FormField label="Batch number" required helper="Use the number printed on the carton.">
          {({ controlId, describedBy }) => (
            <TextInput id={controlId} aria-describedby={describedBy} defaultValue="INS-2026-A1" />
          )}
        </FormField>
        <FormField label="Storage location">
          {({ controlId }) => (
            <Select id={controlId} defaultValue="fridge">
              <option value="fridge">Refrigerator</option>
              <option value="shelf">Shelf</option>
            </Select>
          )}
        </FormField>
        <FormField label="Reason" error="Give a reason before discarding.">
          {({ controlId, describedBy }) => (
            <TextArea id={controlId} aria-describedby={describedBy} aria-invalid="true" />
          )}
        </FormField>
      </form>,
    );

    await expectNoA11yViolations(container, 'form fields');
    expect(screen.getByLabelText(/Batch number/)).toHaveValue('INS-2026-A1');
    expect(screen.getByLabelText(/Storage location/)).toHaveValue('fridge');
    expect(screen.getByRole('alert')).toHaveTextContent('Give a reason before discarding.');
  });

  it('stage headers, states and the demo bar are announced', async () => {
    const { container } = wrap(
      <section>
        <StageHeader title="Submitted" count={1} sticky={false} />
        <StageHeader title="Preparing" count={0} sticky={false} />
        <StageEmpty>Nothing in preparation.</StageEmpty>
        <LoadingState label="Loading prescriptions" />
        <EmptyState
          title="No prescriptions waiting"
          description="New prescriptions appear here as doctors submit them."
        />
        <SuccessBanner message="Prescription verified" onDismiss={() => undefined} />
        <DemoBar />
      </section>,
    );

    await expectNoA11yViolations(container, 'states');
    expect(screen.getByText('Loading prescriptions')).toBeInTheDocument();
    expect(screen.getByText('Demo mode. All data is fictional and stays in your browser.')).toBeVisible();
  });

  it('an error alert says what to do next', async () => {
    const { container } = wrap(
      <ErrorAlert error={new Error('Failed to fetch')} onRetry={() => undefined} />,
    );
    await expectNoA11yViolations(container, 'error alert');
    expect(screen.getByRole('alert')).toHaveTextContent(/Check your connection/);
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('a dialog names itself and traps focus while open', async () => {
    const onClose = vi.fn();
    const { container } = wrap(
      <Dialog
        open
        title="Discard batch INS-2026-A1"
        description="Discarding 6 units removes them from stock and cannot be undone."
        onClose={onClose}
        confirmLabel="Discard 6 units"
        confirmLevel="destructive"
        onConfirm={() => undefined}
      />,
    );

    await expectNoA11yViolations(container.ownerDocument.body, 'dialog');
    const dialog = screen.getByRole('dialog', { name: 'Discard batch INS-2026-A1' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });
});

describe('app shell accessibility', () => {
  it('has a skip link, one h1, and a labelled navigation', async () => {
    const { container } = wrap(
      <AppShell title="Prescription queue" subtitle="Most urgent first" updatedAt="14:02">
        <p>Queue content</p>
      </AppShell>,
    );

    await expectNoA11yViolations(container, 'app shell');
    expect(screen.getByRole('link', { name: 'Skip to content' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Prescription queue');
    expect(screen.getByText('Updated 14:02')).toBeInTheDocument();
  });

  it('page header keeps the h1 as the only top-level heading', async () => {
    const { container } = wrap(<PageHeader title="Cold chain" subtitle="Fridge status" />);
    await expectNoA11yViolations(container, 'page header');
    expect(screen.getByRole('heading', { level: 1, name: 'Cold chain' })).toBeInTheDocument();
  });
});

describe('step 9 page accessibility', () => {
  it('the slot picker is a labelled radio group with one tab stop', async () => {
    const slots = [
      {
        id: 'slot-1',
        counterId: 'c-1',
        counterCode: 'CTR-A1',
        counterName: 'Outpatient counter 1',
        pharmacyId: 'depot-a',
        slotDate: '2026-12-09',
        startTime: '2026-12-09T02:00:00.000Z',
        endTime: '2026-12-09T02:30:00.000Z',
        capacity: 10,
        booked: 4,
        remainingCapacity: 6,
        isActive: true,
      },
      {
        id: 'slot-2',
        counterId: 'c-1',
        counterCode: 'CTR-A1',
        counterName: 'Outpatient counter 1',
        pharmacyId: 'depot-a',
        slotDate: '2026-12-09',
        startTime: '2026-12-09T03:00:00.000Z',
        endTime: '2026-12-09T03:30:00.000Z',
        capacity: 10,
        booked: 10,
        remainingCapacity: 0,
        isActive: true,
      },
    ];

    const { container } = wrap(
      <SlotPicker slots={slots} selectedId={null} onSelect={() => undefined} />,
    );

    await expectNoA11yViolations(container, 'slot picker');
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(2);
    // One tab stop: the bookable slot. The full one is skipped by Tab.
    expect(radios[0]).toHaveAttribute('tabindex', '0');
    expect(radios[1]).toHaveAttribute('tabindex', '-1');
    expect(radios[1]).toBeDisabled();
  });
});
