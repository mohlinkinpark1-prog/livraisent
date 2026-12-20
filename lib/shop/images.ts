/** Photos produits : règles partagées par le formulaire et l'action serveur (bucket « products »). */
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024
export const IMAGE_EXTENSIONS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
export const IMAGE_ACCEPT = Object.keys(IMAGE_EXTENSIONS).join(',')
