import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ShopCard } from '@/components/shop/ShopCard'
import { ProductCard } from '@/components/shop/ProductCard'

const normalize = (s: string | null) => (s ?? '').replace(/[\u00a0\u202f]/g, ' ')

describe('ShopCard', () => {
  it('affiche le badge Fermée quand la boutique est fermée', () => {
    render(<ShopCard shop={{ id: '1', name: 'Chez Momo', description: null, address: 'Rue A', is_open: false }} />)
    expect(screen.getByText('Fermée')).toBeInTheDocument()
    expect(screen.getByRole('link')).toHaveAttribute('href', '/shops/1')
  })
  it('affiche Ouverte, le nom et l’adresse', () => {
    render(<ShopCard shop={{ id: '2', name: 'Épicerie Didouche', description: 'Produits frais', address: 'Alger centre', is_open: true }} />)
    expect(screen.getByText('Ouverte')).toBeInTheDocument()
    expect(screen.getByText('Épicerie Didouche')).toBeInTheDocument()
    expect(screen.getByText('Alger centre')).toBeInTheDocument()
  })
})

describe('ProductCard', () => {
  it('affiche le prix en dinars sans décimales', () => {
    render(<ProductCard product={{ id: 'p', shop_id: 's', name: 'Lait 1 L', description: null, price_dzd: 1250, image_url: null }} />)
    expect(screen.getByText('Lait 1 L')).toBeInTheDocument()
    expect(normalize(screen.getByTestId('price').textContent)).toBe('1 250 DA')
  })
})
