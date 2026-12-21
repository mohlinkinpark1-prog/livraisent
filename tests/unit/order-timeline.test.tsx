import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { OrderTimeline } from '@/components/orders/OrderTimeline'
import { OrderStatusBadge, STATUS_LABELS } from '@/components/orders/OrderStatusBadge'

describe('OrderTimeline', () => {
  it('marque les étapes franchies selon le statut', () => {
    render(<OrderTimeline status="assigned" />)
    expect(screen.getByText('Prête')).toHaveClass('done')
    expect(screen.getByText('Livreur en route')).toHaveClass('done')
    expect(screen.getByText('Récupérée')).not.toHaveClass('done')
    expect(screen.getByText('Livreur en route').closest('li')).toHaveAttribute('aria-current', 'step')
  })

  it('tout est franchi une fois livrée', () => {
    render(<OrderTimeline status="delivered" />)
    expect(screen.getByText('Livrée')).toHaveClass('done')
    expect(screen.getByText('Commande envoyée')).toHaveClass('done')
  })

  it('remplace la frise par un message si la commande est annulée', () => {
    render(<OrderTimeline status="cancelled" />)
    expect(screen.queryByText('Livreur en route')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Commande annulée')
  })

  it('affiche un message si la livraison a échoué', () => {
    render(<OrderTimeline status="failed" />)
    expect(screen.getByRole('status')).toHaveTextContent('Livraison impossible')
  })
})

describe('OrderStatusBadge', () => {
  it('affiche Annulée pour cancelled', () => {
    render(<OrderStatusBadge status="cancelled" />)
    expect(screen.getByText('Annulée')).toBeInTheDocument()
  })
  it('a un libellé français pour chaque statut', () => {
    expect(Object.keys(STATUS_LABELS).sort()).toEqual(
      ['accepted', 'assigned', 'cancelled', 'delivered', 'failed', 'pending', 'picked_up', 'ready'],
    )
  })
})
