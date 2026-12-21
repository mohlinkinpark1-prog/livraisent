import { expect, test } from '@playwright/test'
import { loginAs, ORDERS, setLanguage, SHOP } from './helpers'

// Parcours principaux des 4 rôles sur des données de test (e2e/stack/seed.sql).
// Ils tournent dans l'ordre : la boutique accepte une commande à la fin.

test.describe('visiteur', () => {
  test('voit les boutiques ouvertes et remplit son panier', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Boutiques ouvertes' })).toBeVisible()
    await expect(page.getByText('Supérette El Baraka').first()).toBeVisible()

    await page.goto(`/shops/${SHOP}`)
    await expect(page.getByRole('heading', { level: 1, name: 'Supérette El Baraka' })).toBeVisible()
    await page.getByRole('button', { name: 'Ajouter Lait Candia 1 L au panier' }).click()
    await expect(page.getByText('Ajouté au panier')).toBeVisible()

    await page.goto('/cart')
    await expect(page.getByRole('heading', { name: 'Panier' })).toBeVisible()
    await expect(page.getByText('Lait Candia 1 L')).toBeVisible()
  })

  test('cherche un produit dans toutes les boutiques', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('searchbox', { name: 'Rechercher un produit' }).fill('lait')
    await page.getByRole('button', { name: 'Chercher' }).click()
    await expect(page).toHaveURL(/\/recherche\?q=lait/)
    await expect(page.getByText('Lait Candia 1 L')).toBeVisible()
    await page.getByRole('button', { name: 'Ajouter Lait Candia 1 L au panier' }).click()
    await expect(page.getByText('Ajouté au panier')).toBeVisible()
  })

  test('filtre les boutiques par type', async ({ page }) => {
    await page.goto('/')
    const types = page.getByRole('navigation', { name: 'Types de boutiques' })
    await types.getByRole('link', { name: 'Boulangerie' }).click()
    await expect(page).toHaveURL(/categorie=boulangerie/)
    const list = page.locator('#boutiques')
    await expect(list.getByText('Boulangerie Ennour')).toBeVisible()
    await expect(list.getByText('Phone Store Blida')).toHaveCount(0)
    await types.getByRole('link', { name: 'Toutes' }).click()
    await expect(list.getByText('Phone Store Blida')).toBeVisible()
  })

  test('les heures et les unités s’affichent correctement', async ({ page }) => {
    await page.goto(`/shops/${SHOP}`)
    // « 1 kg » ne doit pas devenir « 1 Kg » (ancien bug de capitalisation)
    await expect(page.getByText('Semoule Mama 1 kg')).toBeVisible()
  })
})

test.describe('client', () => {
  test.beforeEach(async ({ context }) => loginAs(context, 'client'))

  test('envoie un colis par la carte, numéros obligatoires', async ({ page, context }) => {
    await context.grantPermissions(['geolocation'])
    await context.setGeolocation({ latitude: 36.47, longitude: 2.83 })
    await page.goto('/envoyer')
    // Carte d'abord : pas de champ d'adresse à remplir, son numéro déjà prérempli
    await expect(page.getByRole('searchbox', { name: 'Adresse de départ' })).toHaveCount(0)
    await expect(page.getByRole('textbox', { name: 'Téléphone au départ' })).toHaveValue('0550112233')
    await page.getByRole('button', { name: 'Ma position' }).first().click()
    await expect(page.getByText(/^Départ :/)).toBeVisible()
    await page.getByRole('button', { name: 'Ma position' }).nth(1).click()
    await expect(page.getByText(/^Arrivée :/)).toBeVisible()
    await page.getByRole('button', { name: /Trouver un livreur/ }).click()
    await expect(page.getByText('Téléphone du destinataire obligatoire (ex. 0555123456)')).toBeVisible()
  })

  test('suit sa commande, étape en cours mise en avant', async ({ page }) => {
    await page.goto(`/orders/${ORDERS.picked_up}`)
    await expect(page.getByRole('heading', { name: /Commande chez Supérette El Baraka/ })).toBeVisible()
    const current = page.locator('li[aria-current="step"]')
    await expect(current).toContainText('Récupérée')
    await expect(current).toContainText('En cours')
    await expect(page.getByText(/\b(AM|PM)\b/)).toHaveCount(0) // heures en 24 h
  })

  test('voit ses commandes', async ({ page }) => {
    await page.goto('/orders')
    await expect(page.getByText('Supérette El Baraka').first()).toBeVisible()
  })

  test('interface en arabe, de droite à gauche', async ({ context, page }) => {
    await setLanguage(context, 'ar')
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  })
})

test.describe('livreur', () => {
  test.beforeEach(async ({ context }) => loginAs(context, 'livreur'))

  test('peut appeler le client pendant sa course', async ({ page }) => {
    await page.goto(`/livreur/course/${ORDERS.picked_up}`)
    await expect(page.getByRole('link', { name: /Appeler le client/ })).toHaveAttribute('href', 'tel:0550112233')
  })

  test('voit son espace et ses gains', async ({ page }) => {
    await page.goto('/livreur')
    await expect(page.getByRole('switch')).toBeVisible()
    await page.goto('/livreur/gains')
    await expect(page.locator('main')).toContainText('DA')
  })
})

test.describe('admin', () => {
  test.beforeEach(async ({ context }) => loginAs(context, 'admin'))

  test('voit le tableau de bord et les statistiques', async ({ page }) => {
    await page.goto('/admin')
    await expect(page.locator('main')).toContainText('Supérette El Baraka')
    await page.goto('/admin/stats')
    await expect(page.locator('main')).toContainText('DA')
  })
})

test.describe('boutique', () => {
  test.beforeEach(async ({ context }) => loginAs(context, 'boutique'))

  test('compte les commandes en préparation comme « à traiter »', async ({ page }) => {
    await page.goto('/boutique')
    await expect(page.getByText('commande à traiter')).toBeVisible()
  })

  test('accepte une nouvelle commande', async ({ context, page }) => {
    await context.clearCookies()
    await loginAs(context, 'boulangerie')
    await page.goto('/boutique/orders')
    // une seule commande en attente (Makrout) : après acceptation, plus de bouton « Accepter »
    const accept = page.getByRole('button', { name: 'Accepter' })
    await expect(accept).toHaveCount(1)
    await accept.click()
    await expect(accept).toHaveCount(0)
    await page.reload()
    await expect(page.getByRole('button', { name: 'Accepter' })).toHaveCount(0)
  })
})
