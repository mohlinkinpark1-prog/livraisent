/** Porte ou entrée d'une adresse : privé, vu par le client et par le livreur pendant sa course (0054). */
export const DOOR_PHOTOS_BUCKET = 'door-photos'
/** Colis remis : privé, vu par le client, son livreur et l'admin (0056). */
export const DELIVERY_PHOTOS_BUCKET = 'delivery-photos'
/** Durée des liens vers ces photos, en secondes. */
export const PHOTO_URL_SECONDS = 600

export function deliveryPhotoPath(orderId: string): string {
  return `${orderId}/livraison`
}
