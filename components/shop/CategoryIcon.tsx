import {
  Apple,
  Armchair,
  Beef,
  BookOpen,
  CakeSlice,
  Car,
  Coffee,
  Croissant,
  Dumbbell,
  Fish,
  Flower2,
  Gem,
  Hammer,
  Laptop,
  type LucideIcon,
  PawPrint,
  Pill,
  Shirt,
  ShoppingBasket,
  Smartphone,
  SprayCan,
  Store,
  ToyBrick,
  UtensilsCrossed,
  WashingMachine,
} from 'lucide-react'
import type { ShopCategory } from '@/lib/shop/categories'

const ICONS: Record<ShopCategory, LucideIcon> = {
  epicerie: ShoppingBasket,
  boulangerie: Croissant,
  patisserie: CakeSlice,
  boucherie: Beef,
  poissonnerie: Fish,
  'fruits-legumes': Apple,
  restaurant: UtensilsCrossed,
  cafe: Coffee,
  pharmacie: Pill,
  beaute: SprayCan,
  vetements: Shirt,
  bijouterie: Gem,
  telephonie: Smartphone,
  informatique: Laptop,
  electromenager: WashingMachine,
  maison: Armchair,
  quincaillerie: Hammer,
  librairie: BookOpen,
  jouets: ToyBrick,
  sport: Dumbbell,
  'fleurs-cadeaux': Flower2,
  'pieces-auto': Car,
  animalerie: PawPrint,
  autre: Store,
}

/** Icône SVG d'un type de boutique. */
export function CategoryIcon({ category, className }: { category?: string | null; className?: string }) {
  const Icon = ICONS[(category ?? 'autre') as ShopCategory] ?? Store
  return <Icon aria-hidden className={className} />
}
