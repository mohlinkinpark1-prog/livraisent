import { expect, test } from '@playwright/test'
import { loginAs, ORDERS, setLanguage, SHOP, TRACKING_TOKEN, USERS } from './helpers'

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

  test('appelle son livreur et lui écrit depuis la carte', async ({ page }) => {
    await page.goto(`/orders/${ORDERS.picked_up}`)
    await expect(page.getByText('Karim apporte votre commande')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Appeler le livreur' })).toHaveAttribute('href', 'tel:0770556677')
    await page.getByRole('link', { name: 'Écrire au livreur' }).click()
    await expect(page.getByRole('heading', { name: 'Messages avec le livreur' })).toBeInViewport()
  })

  test('voit le classement des livreurs depuis l’accueil', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Classement des livreurs' })).toBeVisible()
    await page.getByRole('link', { name: 'Livreurs', exact: true }).click()
    await expect(page).toHaveURL(/\/classement/)
    await expect(page.locator('main:visible')).toContainText('Karim')
  })

  test('annule une commande pas encore acceptée', async ({ page }) => {
    page.on('dialog', (d) => d.accept())
    await page.goto(`/orders/${ORDERS.cancellable}`)
    await page.getByRole('button', { name: 'Annuler la commande' }).click()
    await expect(page.getByText('Commande annulée')).toBeVisible()
    await page.goto(`/orders/${ORDERS.accepted}`)
    await expect(page.getByRole('heading', { name: /Commande chez/ })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Annuler la commande' })).toHaveCount(0)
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

  test('voit les courses prêtes, même sans carte', async ({ page }) => {
    await page.goto('/livreur/offers')
    await expect(page.getByRole('region', { name: 'Carte des courses' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Accepter à 150 DA' }).first()).toBeVisible()
  })

  test('lit ses avis sans savoir qui les a laissés', async ({ page }) => {
    await page.goto('/livreur')
    await page.getByRole('link', { name: /Mes avis/ }).click()
    await expect(page.getByText('Très rapide')).toBeVisible()
    await expect(page.locator('main:visible')).not.toContainText('Amine')
  })

  test('voit son espace et ses gains', async ({ page }) => {
    await page.goto('/livreur')
    await expect(page.getByRole('switch')).toBeVisible()
    await page.goto('/livreur/gains')
    await expect(page.locator('main')).toContainText('DA')
  })
})

// Une commande bloquée ne doit plus empêcher le livreur de travailler, et l'écran
// du client doit suivre même sans direct (le faux Supabase n'a pas de Realtime).
test.describe('course bloquée', () => {
  test('le livreur la déclare impossible, le client le voit sans recharger, puis il rend la suivante', async ({ browser }) => {
    const clientContext = await browser.newContext()
    await loginAs(clientContext, 'client')
    const client = await clientContext.newPage()
    await client.goto(`/orders/${ORDERS.picked_up}`)
    await expect(client.locator('li[aria-current="step"]')).toContainText('Récupérée')

    const driverContext = await browser.newContext()
    await loginAs(driverContext, 'livreur')
    const driver = await driverContext.newPage()
    driver.on('dialog', (d) => d.accept())
    await driver.goto(`/livreur/course/${ORDERS.picked_up}`)
    await driver.getByRole('button', { name: 'Livraison impossible' }).click()
    await driver.getByRole('button', { name: 'Client absent' }).click()
    await driver.getByRole('button', { name: 'Arrêter la course' }).click()
    await expect(driver.getByRole('heading', { name: 'Livraison impossible' })).toBeVisible()

    await expect(client.getByText('Motif : Client absent')).toBeVisible({ timeout: 25_000 })

    await driver.goto('/livreur/offers')
    await driver.getByRole('button', { name: /^Accepter à/ }).first().click()
    await driver.waitForURL(/\/livreur\/course\//)
    await driver.getByRole('button', { name: 'Rendre la course' }).click()
    await driver.waitForURL(/\/livreur\/offers/)
    await expect(driver.getByRole('button', { name: /^Accepter à/ }).first()).toBeEnabled()
    await clientContext.close()
    await driverContext.close()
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

test('le livreur voit ce qu’il doit, la boutique confirme l’argent reçu', async ({ browser }) => {
  const driverContext = await browser.newContext()
  await loginAs(driverContext, 'livreur')
  const driver = await driverContext.newPage()
  await driver.goto('/livreur')
  await driver.getByRole('link', { name: /à remettre aux boutiques/ }).click()
  await expect(driver.locator('main:visible')).toContainText('Phone Store Blida')

  const shopContext = await browser.newContext()
  await loginAs(shopContext, 'telephonie')
  const shop = await shopContext.newPage()
  shop.on('dialog', (d) => d.accept())
  await shop.goto('/boutique/orders')
  await expect(shop.getByText(/Karim/)).toBeVisible()
  await shop.getByRole('button', { name: /J’ai reçu/ }).click()
  await expect(shop.getByRole('heading', { name: 'Argent à recevoir' })).toHaveCount(0)

  await driver.reload()
  await expect(driver.getByText('Vous ne devez rien aux boutiques.')).toBeVisible()
  await driverContext.close()
  await shopContext.close()
})

test.describe('points à recharger', () => {
  test('la boutique sans point recharge, l’admin confirme, le solde suit', async ({ browser }) => {
    const shopContext = await browser.newContext()
    await loginAs(shopContext, 'telephonie')
    const shop = await shopContext.newPage()
    await shop.goto('/boutique')
    await shop.getByRole('link', { name: /Vous n’avez plus assez de points/ }).click()
    await shop.waitForURL(/\/boutique\/points/)
    await shop.getByText('100 points', { exact: true }).click()
    await shop.getByLabel('3. Référence du paiement BaridiMob').fill('TX-2026-1')
    await shop.getByRole('button', { name: 'J’ai payé, envoyer ma demande' }).click()
    await expect(shop.getByRole('heading', { name: 'Recharge en attente' })).toBeVisible()

    const adminContext = await browser.newContext()
    await loginAs(adminContext, 'admin')
    const admin = await adminContext.newPage()
    admin.on('dialog', (d) => d.accept())
    await admin.goto('/admin/points')
    await expect(admin.locator('main:visible')).toContainText('TX-2026-1')
    await admin.getByRole('button', { name: 'Argent reçu, ajouter les points' }).click()
    await expect(admin.getByText('Aucune demande en attente.')).toBeVisible()

    await shop.reload()
    await expect(shop.locator('main:visible')).toContainText('+100')
    await shop.goto('/boutique')
    // 6 points sont déjà mis de côté pour sa commande prête à 600 DA
    await expect(shop.getByRole('link', { name: /94 points/ })).toBeVisible()
    await expect(shop.getByText('Boutique ouverte : vous recevez des commandes')).toBeVisible()
    await shopContext.close()
    await adminContext.close()
  })

  test('la boutique enregistre ses horaires, sans déborder de l’écran', async ({ context, page }) => {
    await loginAs(context, 'boutique')
    await page.setViewportSize({ width: 360, height: 740 })
    await page.goto('/boutique/settings')
    await page.getByLabel('Fermer automatiquement en dehors des horaires').check()
    const width = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(width).toBeLessThanOrEqual(360)
    await page.getByRole('button', { name: 'Enregistrer les horaires' }).click()
    await expect(page.getByText('Enregistré', { exact: true })).toBeVisible()
  })
})

test.describe('client sans compte', () => {
  test('confirme par WhatsApp avant que le livreur achète', async ({ browser }) => {
    const open = async (role: 'invite' | 'livreur2' | 'admin') => {
      const context = await browser.newContext()
      await loginAs(context, role)
      const page = await context.newPage()
      page.on('dialog', (d) => d.accept())
      return page
    }
    const guest = await open('invite')
    await guest.goto(`/orders/${ORDERS.unconfirmed}`)
    const link = guest.getByRole('link', { name: 'Confirmer sur WhatsApp' })
    await expect(link).toHaveAttribute('href', /^https:\/\/wa\.me\/213\d{9}\?text=.*22222222.*0555667788/)

    const driver = await open('livreur2')
    await driver.goto(`/livreur/course/${ORDERS.unconfirmed}`)
    await expect(driver.getByRole('heading', { name: 'Client pas encore confirmé' })).toBeVisible()
    await expect(driver.getByRole('link', { name: 'Écrire au client sur WhatsApp' })).toHaveAttribute('href', /wa\.me\/213555667788/)
    await expect(driver.getByLabel(/Montant/)).toHaveCount(0)

    const admin = await open('admin')
    await admin.goto('/admin')
    await expect(admin.locator('main:visible')).toContainText('0555667788')
    await admin.getByRole('button', { name: 'Message reçu de ce numéro, confirmer' }).click()
    await expect(admin.getByRole('heading', { name: /Clients à confirmer/ })).toHaveCount(0)

    await driver.reload()
    await expect(driver.getByLabel(/Montant/)).toBeVisible()
    await expect(driver.getByRole('heading', { name: 'Client pas encore confirmé' })).toHaveCount(0)
    await guest.reload()
    await expect(guest.getByRole('heading', { name: 'Livraison libre' })).toBeVisible()
    await expect(link).toHaveCount(0)
    await Promise.all([guest, driver, admin].map((p) => p.context().close()))
  })
})

test.describe('contrôle des comptes', () => {
  test('l’admin cherche, corrige et supprime un client', async ({ context, page }) => {
    await loginAs(context, 'admin')
    await page.goto('/admin/comptes')
    await expect(page.locator('main:visible')).toContainText('client@test.dz')
    await page.getByLabel('Nom, téléphone, e-mail ou boutique').fill('0559 99 88 77')
    await page.getByRole('button', { name: 'Chercher' }).click()
    await page.getByRole('link', { name: /Client à supprimer/ }).click()
    await page.waitForURL(/\/admin\/comptes\/.{36}$/)
    await page.getByLabel('Nom complet').fill('Nom corrigé')
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.getByRole('heading', { name: 'Nom corrigé' })).toBeVisible()
    await page.getByRole('button', { name: 'Supprimer le compte…' }).click()
    const confirm = page.getByRole('button', { name: 'Supprimer pour toujours' })
    await expect(confirm).toBeDisabled()
    await page.getByLabel('Écrivez SUPPRIMER pour confirmer').fill('supprimer')
    await confirm.click()
    await page.waitForURL(/\/admin\/comptes$/)
    await page.goto('/admin/comptes?q=corrig')
    await expect(page.getByText('Aucun compte trouvé.')).toBeVisible()
  })

  test('l’admin corrige une boutique et un livreur', async ({ context, page }) => {
    await loginAs(context, 'admin')
    await page.goto(`/admin/comptes/${USERS.boulangerie}`)
    await page.getByLabel('Description (facultatif)').fill('Pain chaud toute la journée')
    await page.getByRole('button', { name: 'Enregistrer' }).last().click()
    await expect(page.getByText('Réglages enregistrés.')).toBeVisible()
    await page.goto(`/admin/comptes/${USERS.livreur2}`)
    await page.getByLabel('Numéro d’immatriculation').fill('12345 116 09')
    await page.getByRole('button', { name: 'Enregistrer' }).last().click()
    await expect(page.getByText('Enregistré', { exact: true })).toBeVisible()
  })

  test('chacun ouvre « Mon compte » et corrige ses informations', async ({ browser }) => {
    for (const role of ['client', 'boutique', 'livreur', 'invite'] as const) {
      const context = await browser.newContext({ viewport: { width: 360, height: 740 } })
      await loginAs(context, role)
      const page = await context.newPage()
      await page.goto('/orders/x')
      await page.getByRole('link', { name: 'Mon compte' }).click()
      await expect(page.getByRole('heading', { name: 'Mon compte', exact: true })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Mon véhicule' })).toHaveCount(role === 'livreur' ? 1 : 0)
      const name = page.getByLabel('Nom complet')
      await name.fill(await name.inputValue())
      await page.getByRole('button', { name: 'Enregistrer' }).first().click()
      await expect(page.getByText('Enregistré', { exact: true })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
      await context.close()
    }
  })

  test('un client n’ouvre pas la liste des comptes', async ({ context, page }) => {
    await loginAs(context, 'client')
    const response = await page.goto('/admin/comptes')
    expect(await page.locator('body').textContent()).not.toContain('boutique@test.dz')
    expect(response?.ok() || response?.status() === 404).toBeTruthy()
  })
})

test('l’admin lit un message WhatsApp et le range', async ({ context, page }) => {
  await loginAs(context, 'admin')
  await page.goto('/admin/messages')
  await expect(page.locator('main:visible')).toContainText('C\'est pour demain matin')
  // Sans jeton Meta dans les tests : la réponse ne part pas, et le texte reste
  await page.getByLabel('Répondre à Amina').fill('Oui, demain à 9 h')
  await page.getByRole('button', { name: 'Envoyer' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'La réponse n’est pas partie' })).toBeVisible()
  await expect(page.getByLabel('Répondre à Amina')).toHaveValue('Oui, demain à 9 h')
  await page.getByRole('button', { name: 'Marquer traité' }).click()
  await expect(page.getByText('Aucun message en attente.')).toBeVisible()
  await page.getByRole('link', { name: 'Traités' }).click()
  await expect(page.locator('main:visible')).toContainText('Amina')
})

test('mot de passe oublié : le lien se demande sur WhatsApp', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('link', { name: 'Mot de passe oublié ?' }).click()
  await expect(page.getByRole('link', { name: 'Recevoir le lien sur WhatsApp' })).toHaveAttribute('href', /wa\.me\/213671777134\?text=.*mot%20de%20passe/)
  await page.goto('/nouveau-mot-de-passe?token=x')
  await page.getByLabel(/Nouveau mot de passe/).fill('nouveau-mot')
  await page.getByRole('button', { name: 'Enregistrer et me connecter' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Ce lien n’est plus valable' })).toBeVisible()
})

test('la page Confidentialité s’ouvre sans compte, dans les deux langues', async ({ page }) => {
  await page.goto('/confidentialite')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(['Confidentialité', 'الخصوصية'])
})

test('l’admin crée un code promo, le client l’utilise, le journal garde la trace', async ({ browser }) => {
  const adminContext = await browser.newContext()
  await loginAs(adminContext, 'admin')
  const admin = await adminContext.newPage()
  await admin.goto('/admin')
  await admin.getByRole('link', { name: 'Codes promo' }).click()
  await admin.getByLabel('Code', { exact: true }).fill('bienvenue')
  await admin.getByLabel('Seulement pour la première commande').uncheck()
  await admin.getByRole('button', { name: 'Créer le code' }).click()
  await expect(admin.getByText('BIENVENUE')).toBeVisible()

  const clientContext = await browser.newContext()
  await loginAs(clientContext, 'client')
  const client = await clientContext.newPage()
  await client.goto('/envoyer')
  const promo = client.getByLabel('Code promo (facultatif)')
  await promo.fill('FAUX')
  await client.getByRole('button', { name: 'Appliquer' }).click()
  await expect(client.getByText('Code promo inconnu')).toBeVisible()
  await promo.fill('bienvenue')
  await client.getByRole('button', { name: 'Appliquer' }).click()
  await expect(client.getByText(/Code BIENVENUE : jusqu’à 100/)).toBeVisible()
  await expect(client.getByRole('button', { name: /Trouver un livreur · 100/ })).toBeVisible()

  await admin.goto('/admin/journal')
  await expect(admin.getByText('Code promo créé : BIENVENUE')).toBeVisible()
  await adminContext.close()
  await clientContext.close()
})

test('le client met une boutique en favori, puis la retire', async ({ context, page }) => {
  await page.goto(`/shops/${SHOP}`)
  await expect(page.getByRole('link', { name: 'Ajouter aux favoris' })).toHaveAttribute('href', `/login?next=/shops/${SHOP}`)
  await loginAs(context, 'client')
  await page.goto(`/shops/${SHOP}`)
  await page.getByRole('button', { name: 'Ajouter aux favoris' }).click()
  await expect(page.getByRole('button', { name: 'Dans vos favoris' })).toBeEnabled()
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Vos boutiques favorites' })).toBeVisible()
  await page.goto(`/shops/${SHOP}`)
  await page.getByRole('button', { name: 'Dans vos favoris' }).click()
  await expect(page.getByRole('button', { name: 'Ajouter aux favoris' })).toBeEnabled()
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Boutiques ouvertes' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Vos boutiques favorites' })).toHaveCount(0)
})

test('le client partage son code de parrainage et ne peut pas s’en servir', async ({ context, page }) => {
  await loginAs(context, 'client')
  await page.goto('/compte')
  const code = (await page.getByText(/^AMI[A-Z2-9]{5}$/).textContent())!
  await expect(page.getByRole('link', { name: 'Envoyer mon code sur WhatsApp' })).toHaveAttribute('href', new RegExp(`wa\\.me/\\?text=.*${code}`))
  await page.goto('/envoyer')
  await page.getByLabel('Code promo (facultatif)').fill(code)
  await page.getByRole('button', { name: 'Appliquer' }).click()
  await expect(page.getByText('C\'est votre propre code : partagez-le avec un ami')).toBeVisible()
})

test('la boutique télécharge le relevé du mois', async ({ context, page }) => {
  await loginAs(context, 'telephonie') // a une commande livrée hier : peut-être le mois dernier
  await page.goto('/boutique/stats')
  await page.getByRole('link', { name: 'Relevé du mois' }).click()
  await expect(page.getByText('Argent reçu')).toBeVisible()
  const month = new Date(Date.now() - 22 * 60 * 60 * 1000).toISOString().slice(0, 7)
  await page.goto(`/boutique/releve?mois=${month}`)
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Télécharger (Excel)' }).click()
  expect((await download).suggestedFilename()).toMatch(/^wassalli-\d{4}-\d{2}\.xlsx$/)
  await page.getByRole('link', { name: 'Mois précédent' }).click()
  await expect(page.getByRole('link', { name: 'Mois suivant' })).toBeVisible()
})

test('choix d’un produit, zone, adresse enregistrée et produit manquant', async ({ browser }) => {
  const position = { latitude: 36.53, longitude: 2.86 } // environ 7 km de la boutique
  const shopContext = await browser.newContext()
  await loginAs(shopContext, 'boutique')
  const shop = await shopContext.newPage()
  await shop.goto('/boutique/products')
  const coffee = shop.getByRole('listitem').filter({ hasText: 'Café Bonal 250 g' })
  await coffee.getByRole('button', { name: 'Tailles et suppléments' }).click()
  await coffee.getByRole('button', { name: 'Ajouter un choix' }).click()
  await coffee.getByLabel('Nom du choix').fill('Mouture')
  await coffee.getByLabel('Réponse 1').fill('Fine')
  await coffee.getByLabel('Réponse 2').fill('En grains')
  await coffee.getByLabel('Supplément 2 (DA)').fill('40')
  await coffee.getByRole('button', { name: 'Enregistrer les choix' }).click()
  await expect(coffee.getByRole('button', { name: 'Tailles et suppléments (1)' })).toBeVisible()
  const zone = async (km: string) => {
    await shop.goto('/boutique/settings')
    await shop.getByLabel('Distance maximum (km)').fill(km)
    await shop.getByRole('button', { name: 'Enregistrer la zone' }).click()
    await expect(shop.getByText('Enregistré', { exact: true })).toBeVisible()
  }
  await zone('5')
  // Un autre parcours pose des horaires : sans eux, la boutique reste ouverte à toute heure
  await shop.getByLabel('Fermer automatiquement en dehors des horaires').uncheck()
  await expect(shop.getByText('Sans horaires, seul le bouton')).toBeVisible()
  await shop.waitForLoadState('networkidle')

  const clientContext = await browser.newContext({ geolocation: position, permissions: ['geolocation'] })
  await loginAs(clientContext, 'client')
  const client = await clientContext.newPage()
  await client.goto(`/shops/${SHOP}`)
  await expect(client.getByText('Livre jusqu’à 5 km')).toBeVisible()
  await client.getByRole('button', { name: 'Ajouter Café Bonal 250 g au panier' }).click()
  const dialog = client.getByRole('dialog')
  await dialog.getByLabel('En grains').check()
  await dialog.getByRole('button', { name: /Ajouter · 300/ }).click()
  await expect(dialog).toHaveCount(0)
  await client.getByRole('button', { name: 'Ajouter Lait Candia 1 L au panier' }).click()
  await client.goto('/checkout')
  await expect(client.getByText('1 × Café Bonal 250 g (En grains)')).toBeVisible()
  await client.getByRole('button', { name: 'Ma position' }).click()
  await expect(client.getByText('Cette boutique ne livre pas aussi loin')).toBeVisible()
  const order = client.getByRole('button', { name: 'Commander', exact: true })
  await expect(order).toBeDisabled()
  await client.getByRole('button', { name: 'Enregistrer cette adresse' }).click()
  await client.getByRole('button', { name: 'Maison' }).click()
  await client.getByRole('button', { name: 'Enregistrer', exact: true }).click()
  await expect(client.getByRole('button', { name: 'Maison' })).toHaveAttribute('aria-pressed', 'true')

  await zone('')
  await client.goto('/checkout')
  await client.getByRole('button', { name: 'Maison' }).click()
  await expect(client.getByText(/Prix conseillé pour/)).toBeVisible()
  await order.click()
  await client.waitForURL(/\/orders\/[0-9a-f-]{36}/)

  await shop.goto('/boutique/orders')
  const card = shop.getByRole('article').filter({ hasText: 'Café Bonal 250 g (En grains)' })
  await card.getByRole('button', { name: 'Produit manquant' }).click()
  await card.getByLabel('Lait Candia 1 L').check()
  await card.getByRole('button', { name: 'Demander au client' }).click()
  await expect(card.getByText(/Attendez sa réponse/)).toBeVisible()
  await expect(card.getByRole('button', { name: 'Commande prête' })).toHaveCount(0)

  await client.reload()
  await expect(client.getByRole('heading', { name: 'La boutique n’a plus : Lait Candia 1 L' })).toBeVisible()
  await client.getByRole('button', { name: 'Recevoir le reste' }).click()
  await expect(client.getByRole('heading', { name: /La boutique n’a plus/ })).toHaveCount(0)
  await expect(client.getByText('Lait Candia 1 L')).toHaveCount(0)
  await shop.reload()
  await expect(card.getByRole('button', { name: 'Commande prête' })).toBeVisible()

  await client.goto('/compte')
  await client.getByRole('button', { name: 'Supprimer Maison' }).click()
  await expect(client.getByRole('heading', { name: 'Mes adresses' })).toHaveCount(0)
  await shopContext.close()
  await clientContext.close()
})

test('la recherche ignore les accents', async ({ page }) => {
  await page.goto('/recherche?q=l%C3%A0it%20CANDIA')
  await expect(page.getByText('Lait Candia 1 L')).toBeVisible()
})

test('un gros catalogue s’affiche par morceaux et se cherche dans la boutique', async ({ page }) => {
  await page.goto(`/shops/${SHOP}?q=candia`)
  await expect(page.getByText('Lait Candia 1 L')).toBeVisible()
  await expect(page.getByText('Semoule Mama 1 kg')).toHaveCount(0)
  await page.getByRole('searchbox', { name: 'Chercher dans cette boutique' }).fill('')
  await page.locator('main').getByRole('button', { name: 'Chercher' }).click()
  await expect(page.getByText('Semoule Mama 1 kg')).toBeVisible()
})

test('se déconnecter depuis « Mon compte »', async ({ page, context }) => {
  await loginAs(context, 'client')
  await page.goto('/compte')
  await page.locator('main').getByRole('button', { name: 'Déconnexion' }).click()
  await expect(page.getByRole('link', { name: 'Connexion' })).toBeVisible()
})

test('aucun autre site ne peut afficher l’app dans un cadre', async ({ request }) => {
  const headers = (await request.get('/login')).headers()
  expect(headers['x-frame-options']).toBe('SAMEORIGIN')
  expect(headers['content-security-policy']).toContain("frame-ancestors 'self'")
  expect(headers['x-content-type-options']).toBe('nosniff')
})

for (const lang of ['fr', 'ar'] as const) {
  test(`rien ne dépasse d’un petit écran (${lang})`, async ({ page, context }) => {
    await setLanguage(context, lang)
    for (const width of [320, 360]) {
      await page.setViewportSize({ width, height: 700 })
      for (const url of ['/', `/shops/${SHOP}`, '/login']) {
        await page.goto(url)
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
        expect(extra, `${url} à ${width} px`).toBe(0)
      }
    }
  })
}

// Colis en route avec le 3e livreur : ces parcours se suivent, la livraison est la dernière.
test.describe('colis, porte, photo et deux courses', () => {
  test('le client montre sa porte, son livreur la voit', async ({ browser }) => {
    const client = await (await browser.newContext()).newPage()
    await loginAs(client.context(), 'client')
    await client.goto(`/orders/${ORDERS.parcel}`)
    await client.getByRole('button', { name: 'Aider le livreur à trouver la porte' }).click()
    await client.getByLabel('Repère (facultatif)').fill('Portail vert, en face de la mosquée')
    await client.getByLabel('Photo de la porte (facultatif)').setInputFiles({ name: 'porte.png', mimeType: 'image/png', buffer: await client.screenshot() })
    await expect(client.getByRole('img', { name: 'Photo de la porte' })).toBeVisible()
    await client.getByRole('button', { name: 'Enregistrer', exact: true }).click()
    await expect(client.getByRole('button', { name: 'Changer le repère ou la photo de la porte' })).toBeVisible()

    const driver = await (await browser.newContext()).newPage()
    await loginAs(driver.context(), 'livreur3')
    await driver.goto(`/livreur/course/${ORDERS.parcel}`)
    await expect(driver.getByText('Portail vert, en face de la mosquée')).toBeVisible()
    const photo = driver.getByRole('img', { name: 'Photo de la porte' })
    await expect.poll(() => photo.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0)
    await Promise.all([client, driver].map((p) => p.context().close()))
  })

  test('le destinataire suit son colis sans compte, sans rien voir de privé', async ({ browser, page }) => {
    const client = await (await browser.newContext()).newPage()
    await loginAs(client.context(), 'client')
    await client.goto(`/orders/${ORDERS.parcel}`)
    const href = await client.getByRole('link', { name: 'Envoyer le suivi sur WhatsApp' }).getAttribute('href')
    expect(href).toContain('wa.me/213556778899')
    expect(decodeURIComponent(href!)).toContain(`/suivi/${TRACKING_TOKEN}`)
    expect(href).toContain('4821')
    await client.context().close()

    await page.goto(`/suivi/${TRACKING_TOKEN}`)
    await expect(page.getByRole('heading', { name: 'Votre colis' })).toBeVisible()
    await expect(page.getByText('Envoyé par Amine')).toBeVisible()
    await expect(page.getByText(/^Arrivée dans environ/)).toBeVisible()
    const html = await page.content()
    for (const secret of ['Belkacem', 'Meziane', '0550112233', '0556778899', '0772334455', 'Khazrouna', 'Tiar', 'livres', '4821', 'Portail vert']) expect(html).not.toContain(secret)

    await page.goto(`/suivi/${TRACKING_TOKEN.replace('0', '1')}`)
    await expect(page.getByRole('heading', { name: 'Ce lien de suivi n’est plus valable' })).toBeVisible()
  })

  test('le livreur ajoute une course sur son trajet, puis livre avec une photo', async ({ browser }) => {
    const driver = await (await browser.newContext()).newPage()
    await loginAs(driver.context(), 'livreur3')
    await driver.goto('/livreur/offers')
    await expect(driver.getByText('Vous pouvez en ajouter une, sur le même trajet.', { exact: false })).toBeVisible()
    await expect(driver.getByText(/^Sur votre trajet/).first()).toBeVisible()
    await driver.getByRole('button', { name: /^Accepter à/ }).first().click()
    await driver.waitForURL(/\/livreur\/course\//)
    await expect(driver.getByRole('heading', { name: 'Vos deux courses, dans l’ordre' })).toBeVisible()
    await driver.goto('/livreur/offers')
    await expect(driver.getByText('Vous avez déjà deux courses', { exact: false })).toBeVisible()

    await driver.goto(`/livreur/course/${ORDERS.parcel}`)
    await driver.getByLabel(/code/i).fill('4821')
    await driver.getByRole('button', { name: 'Confirmer la livraison' }).click()
    await expect(driver.getByText('Pas de photo : en cas de litige', { exact: false })).toBeVisible()
    await driver.getByLabel('Photo de la commande remise').setInputFiles({ name: 'colis.png', mimeType: 'image/png', buffer: await driver.screenshot() })
    await expect(driver.getByText('Photo ajoutée (reprendre)')).toBeVisible()
    await driver.getByRole('button', { name: 'Confirmer la livraison' }).click()
    await expect(driver.getByRole('button', { name: 'Confirmer la livraison' })).toHaveCount(0)

    const client = await (await browser.newContext()).newPage()
    await loginAs(client.context(), 'client')
    await client.goto(`/orders/${ORDERS.parcel}`)
    const photo = client.getByRole('img', { name: 'Photo de la livraison' })
    await expect.poll(() => photo.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0)
    await Promise.all([client, driver].map((p) => p.context().close()))
  })

  test('le client répète une commande, la met en pause puis la supprime', async ({ context, page }) => {
    page.on('dialog', (d) => d.accept())
    await loginAs(context, 'client')
    await page.goto(`/orders/${ORDERS.delivered}`)
    await page.getByRole('button', { name: 'Répéter cette commande' }).click()
    await page.getByRole('button', { name: 'Vendredi' }).click()
    await page.getByRole('button', { name: 'Répéter', exact: true }).click()
    await page.getByRole('link', { name: 'Voir mes commandes répétées' }).click()
    await expect(page.getByRole('heading', { name: 'Commandes répétées' })).toBeVisible()
    await expect(page.getByText(/^Prochain envoi :/)).toBeVisible()
    await page.getByRole('button', { name: 'Mettre en pause' }).click()
    await expect(page.getByText('En pause')).toBeVisible()
    await page.getByRole('button', { name: /^Supprimer/ }).click()
    await expect(page.getByRole('heading', { name: 'Commandes répétées' })).toHaveCount(0)
  })
})
