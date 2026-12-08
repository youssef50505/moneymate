import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { Modal } from '../components/Modal'
import { I18nProvider } from '../i18n'

function Harness({ onClose }: { onClose: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <I18nProvider initialLang="en">
      <button
        type="button"
        onClick={() => setOpen(true)}
      >
        open dialog
      </button>
      <Modal
        title="Add a transaction"
        open={open}
        onClose={() => {
          setOpen(false)
          onClose()
        }}
        footer={
          <button type="button" onClick={() => setOpen(false)}>
            Save
          </button>
        }
      >
        <label>
          Amount
          <input aria-label="amount" />
        </label>
      </Modal>
    </I18nProvider>
  )
}

describe('Modal', () => {
  it('is not in the document while it is closed', () => {
    render(<Harness onClose={vi.fn()} />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('moves focus into the dialog when it opens', async () => {
    const user = userEvent.setup()
    render(<Harness onClose={vi.fn()} />)

    await user.click(screen.getByRole('button', { name: 'open dialog' }))

    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /close/i })).toHaveFocus()
  })

  it('keeps Tab inside the dialog', async () => {
    const user = userEvent.setup()
    render(<Harness onClose={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: 'open dialog' }))

    const close = screen.getByRole('button', { name: /close/i })
    const save = screen.getByRole('button', { name: 'Save' })

    await user.tab() // close -> amount
    expect(screen.getByLabelText('amount')).toHaveFocus()
    await user.tab() // amount -> save
    expect(save).toHaveFocus()
    await user.tab() // save wraps to close
    expect(close).toHaveFocus()
    await user.tab({ shift: true }) // close wraps back to save
    expect(save).toHaveFocus()
  })

  it('closes on Escape', async () => {
    const onClose = vi.fn()
    const user = userEvent.setup()
    render(<Harness onClose={onClose} />)
    await user.click(screen.getByRole('button', { name: 'open dialog' }))

    await user.keyboard('{Escape}')

    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('returns focus to the control that opened it', async () => {
    const user = userEvent.setup()
    render(<Harness onClose={vi.fn()} />)
    const trigger = screen.getByRole('button', { name: 'open dialog' })

    await user.click(trigger)
    await user.keyboard('{Escape}')

    expect(trigger).toHaveFocus()
  })
})
