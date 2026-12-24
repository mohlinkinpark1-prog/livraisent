// Gabarit du site de présentation : une page HTML sans framework, la même pour les deux langues.
import CONTACT from '../lib/contact.json' with { type: 'json' }
import { TEXTES } from './textes.mjs'

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

const LOGO = (fond, trait) =>
  `<svg viewBox="0 0 72 72" aria-hidden="true"><path d="M4 26H18M2 38H16M8 50H20" fill="none" stroke="${fond}" stroke-width="5" stroke-linecap="round"/><path d="M46 4c-13.3 0-24 10.3-24 23.2C22 43.5 46 68 46 68s24-24.5 24-40.8C70 14.3 59.3 4 46 4z" fill="${fond}"/><path d="M36 28l7.5 7.5L57 22" fill="none" stroke="${trait}" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`

const CSS = (a) => `
@font-face{font-family:Cairo;font-weight:200 1000;font-display:swap;src:url(${a}police/cairo-arabe.woff2) format("woff2");unicode-range:U+0600-06FF,U+0750-077F,U+200C-200F,U+FB50-FDFF,U+FE70-FEFC}
@font-face{font-family:Cairo;font-weight:200 1000;font-display:swap;src:url(${a}police/cairo-latin.woff2) format("woff2");unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+2000-206F,U+20AC}
:root{color-scheme:light;--orange:#ff5a1f;--encre:#111a29;--jaune:#ffbd35;--vert:#0a6b43;--bleu:#1c48c9;--gris:#4d5666;--clair:#e4e9f0}
*{box-sizing:border-box;min-width:0}
html{scroll-behavior:smooth;scroll-padding-top:76px;-webkit-text-size-adjust:100%}
body{margin:0;background:#fff;color:var(--encre);font:400 17px/1.6 Cairo,system-ui,"Segoe UI",Tahoma,sans-serif;overflow-x:clip}
img,video,svg{display:block;max-width:100%}
h1,h2,h3,p,ul,ol{margin:0}ul,ol{padding:0;list-style:none}
h1,h2{font-weight:850;text-wrap:balance;line-height:1.08;letter-spacing:-.025em}
[dir=rtl] h1,[dir=rtl] h2{letter-spacing:0;line-height:1.3}
h1{font-size:clamp(38px,5.2vw,68px)}h2{font-size:clamp(31px,4vw,50px)}h3{font-size:21px;line-height:1.35;font-weight:750}
a{color:inherit}:focus-visible{outline:3px solid currentColor;outline-offset:3px;border-radius:8px}
.saut{position:absolute;inset-inline-start:-999px}.saut:focus{inset-inline-start:16px;top:12px;z-index:20;background:#fff;padding:10px 16px}
.bande{padding-block:clamp(56px,8vw,112px)}
.dans{width:min(1200px,100% - 40px);margin-inline:auto}
.duo{display:grid;gap:clamp(36px,6vw,88px);align-items:center}
.chapeau{font-size:19px;margin-top:18px;max-width:36em}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:54px;padding:10px 28px;border-radius:999px;font-weight:750;text-decoration:none;text-align:center;transition:transform .15s}
.btn:hover{transform:translateY(-2px)}
.noir{background:var(--encre);color:#fff}.blanc{background:#fff;color:var(--encre)}.trait{box-shadow:inset 0 0 0 2px var(--encre)}
.actions{display:flex;flex-wrap:wrap;gap:12px;margin-top:30px}.note{margin-top:18px;font-size:15px}

.tete{position:sticky;top:0;z-index:10;background:var(--orange)}
.tete .dans{display:flex;align-items:center;gap:10px;height:68px}
.logo{display:flex;align-items:center;gap:9px;font-size:23px;font-weight:850;text-decoration:none;margin-inline-end:auto;white-space:nowrap}
.logo svg{width:36px;height:36px}.logo bdi:first-of-type{font-style:italic}
.tete nav{display:none;gap:4px}.tete nav a,.langue{display:inline-flex;align-items:center;min-height:44px;padding-inline:11px;font-weight:650;font-size:16px;text-decoration:none}
.tete nav a:hover,.langue:hover{text-decoration:underline;text-underline-offset:5px}
.tete .btn{min-height:44px;padding:6px 20px;font-size:16px}

.hero{background:var(--orange);overflow:hidden}
.hero .mots{padding-block:clamp(26px,5vw,72px) 34px}
.hero .chapeau{font-weight:550}
.hero .note{font-weight:600}
.hero img{width:100%;height:min(105vw,520px);object-fit:cover;object-position:46% 45%}

.pas{display:grid;gap:56px;margin-top:clamp(36px,5vw,64px)}
.pas li{display:grid;gap:22px;align-content:start}
.pas h3{font-size:24px}.pas p{color:var(--gris);margin-top:6px}
.scene{height:430px;border-radius:32px;overflow:hidden;display:flex;justify-content:center;padding-top:38px}
.pas li:nth-child(1) .scene{background:var(--jaune)}.pas li:nth-child(2) .scene{background:var(--orange)}.pas li:nth-child(3) .scene{background:var(--bleu)}
.tel{flex:none;width:min(282px,82%);height:max-content;border:9px solid #0c121d;border-radius:42px;overflow:hidden;background:var(--clair);box-shadow:0 22px 44px #0c121d40}
.tel img{width:100%;height:auto}

.colis{background:var(--jaune)}
.colis .objet{width:100%;height:auto}
.lignes{margin-top:28px;border-top:2px solid}.lignes li{padding-block:15px;border-bottom:2px solid}
.lignes h3+p{margin-top:2px}

.confiance{background:var(--encre);color:#fff}
.coffre{position:relative;display:grid;justify-items:center}
.coffre img{width:min(300px,66%);height:auto}
.code{display:flex;gap:10px;margin-top:-54px;direction:ltr}
.code b{display:grid;place-items:center;width:clamp(58px,17vw,82px);aspect-ratio:5/6;border-radius:18px;background:#fff;color:var(--encre);font-size:clamp(38px,10vw,54px);line-height:1;font-weight:850;box-shadow:0 10px 24px #0006}
.points{display:grid;gap:24px;margin-top:34px}.points p{color:#c5cedc;margin-top:2px}

.pro .chapeau{font-weight:550}
.vert{background:var(--vert);color:#fff}.bleu{background:var(--bleu);color:#fff}
.oui{display:grid;gap:12px;margin-top:26px}.oui li{display:grid;grid-template-columns:26px 1fr;gap:12px}
.oui svg{width:26px;height:26px;margin-top:2px}
.pro{overflow:hidden}.pro .tel{width:min(320px,84%);height:560px;margin-inline:auto}

.appli{background:var(--jaune)}.qr{display:none;align-items:center;gap:18px;margin-top:24px;font-weight:650}.qr img{border-radius:14px}

.films{display:grid;grid-auto-flow:column;grid-auto-columns:min(236px,64vw);gap:18px;overflow-x:auto;scroll-snap-type:x proximity;margin-top:36px;padding-bottom:18px;padding-inline:max(20px,(100% - 1200px)/2)}
.films li{scroll-snap-align:center}
.film{position:relative;border-radius:24px;overflow:hidden;background:var(--encre);aspect-ratio:9/16}
.film video{width:100%;height:100%;object-fit:cover}
.film button{position:absolute;inset:0;width:100%;border:0;background:none;cursor:pointer;display:grid;place-items:end start;padding:14px}
.film button:focus-visible{outline:4px solid var(--encre);outline-offset:-8px;border-radius:24px}
.film button span{display:grid;place-items:center;width:58px;height:58px;border-radius:50%;background:#fff;box-shadow:0 8px 22px #0005}
.film button svg{width:26px;height:26px;margin-left:4px}
.films h3{font-size:17px;margin-top:12px}

.faq{background:var(--clair)}
.faq .duo{align-items:start}
details{border-top:2px solid var(--encre)}details:last-child{border-bottom:2px solid var(--encre)}
summary{display:flex;justify-content:space-between;gap:16px;align-items:center;min-height:62px;padding-block:12px;font-weight:750;font-size:19px;cursor:pointer;list-style:none}
summary::-webkit-details-marker{display:none}summary::after{content:"+";font-size:30px;line-height:1;font-weight:500}details[open] summary::after{content:"\\2212"}
details p{padding-bottom:20px;max-width:40em}

.fin{background:var(--orange);text-align:center}.fin .btn{margin-top:28px}
.pied{background:var(--encre);color:#fff;padding-block:36px}
.pied .dans{display:flex;flex-wrap:wrap;gap:14px 26px;align-items:center}.pied p{color:#c5cedc;margin-inline-end:auto}
.pied .logo{margin:0}.pied a:not(.logo){display:inline-flex;align-items:center;min-height:44px}

@media(max-width:400px){.tete .dans{gap:2px}.logo{font-size:20px}.logo bdi+bdi{display:none}.tete .btn{padding-inline:15px}}
@media(max-width:560px){.hero .actions .btn{flex:1 1 100%}}
@media(min-width:760px){.pas{grid-template-columns:repeat(3,minmax(0,1fr));gap:26px}.points{grid-template-columns:1fr 1fr}.duo{grid-template-columns:repeat(2,minmax(0,1fr))}
.inverse>:first-child{order:2}.pro .tel{height:640px;align-self:end;margin-bottom:calc(-60px - clamp(56px,8vw,112px))}
.appli .tel{width:min(400px,92%);height:820px}
.hero{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);min-height:min(700px,calc(100vh - 68px))}
.hero .mots{width:auto;margin:0;align-self:center;padding-inline-start:max(20px,(100vw - 1200px)/2);padding-inline-end:clamp(24px,4vw,64px)}
.hero .cadre{position:relative}.hero img{position:absolute;inset:0;height:100%}}
@media(min-width:1080px){.tete nav{display:flex}.tete nav a,.langue{padding-inline:9px}}
@media(min-width:900px) and (hover:hover){.qr{display:flex}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}.btn{transition:none}}
`

const COCHE = '<svg viewBox="0 0 26 26" aria-hidden="true"><circle cx="13" cy="13" r="13" fill="#fff"/><path d="M7.5 13.5l4 4 7.5-8.5" fill="none" stroke="#111a29" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>'

/**
 * Page complète d'une langue.
 * @param {'fr' | 'ar'} langue
 * @param {{ fichiers: string, app: string, pages: { fr: string, ar: string }, site?: string }} adresses
 *   fichiers : dossier des images et vidéos ; app : préfixe des liens vers l'application ;
 *   pages : adresse de chaque langue ; site : domaine public, pour le partage et les moteurs de recherche.
 */
export function page(langue, { fichiers: f, app, pages, site = '' }) {
  const t = TEXTES[langue]
  const autre = langue === 'fr' ? 'ar' : 'fr'
  const sens = langue === 'ar' ? 'rtl' : 'ltr'
  const whatsapp = `https://wa.me/${CONTACT.whatsapp}`
  const lien = (chemin) => `${app}${chemin}`
  const tel = (nom) =>
    `<div class="tel"><img src="${f}img/${nom}-${langue}.webp" width="560" height="1177" loading="lazy" alt=""></div>`
  const metas = site
    ? `<link rel="canonical" href="${site}${pages[langue]}">
<link rel="alternate" hreflang="fr" href="${site}${pages.fr}"><link rel="alternate" hreflang="ar" href="${site}${pages.ar}">
<meta property="og:type" content="website"><meta property="og:url" content="${site}${pages[langue]}">
<meta property="og:title" content="${esc(t.titre)}"><meta property="og:description" content="${esc(t.description)}">
<meta property="og:image" content="${site}${f}img/partage.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:locale" content="${langue}_DZ"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/icon.svg" type="image/svg+xml">`
    : ''
  const pro = (cle, classe, ecran, chemin, ordre) => `
<section class="bande pro ${classe}" id="${cle}"><div class="dans duo ${ordre}">
<div><h2>${esc(t[cle].titre)}</h2><p class="chapeau">${esc(t[cle].texte)}</p>
<ul class="oui">${t[cle].liste.map((x) => `<li>${COCHE}<span>${esc(x)}</span></li>`).join('')}</ul>
<div class="actions"><a class="btn blanc" href="${lien(chemin)}">${esc(t[cle].bouton)}</a></div><p class="note">${esc(t[cle].note)}</p></div>
${tel(ecran)}</div></section>`

  return `<!doctype html>
<html lang="${langue}" dir="${sens}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(t.titre)}</title>
<meta name="description" content="${esc(t.description)}"><meta name="theme-color" content="#ff5a1f">
${metas}
<style>${CSS(f)}</style>
</head>
<body>
<a class="saut" href="#contenu">${esc(t.aller)}</a>
<header class="tete" id="haut"><div class="dans">
<a class="logo" href="#haut">${LOGO('#111a29', '#ff5a1f')}<bdi>Wassalli</bdi><bdi lang="ar">وصّلي</bdi></a>
<nav>${t.menu.map(([h, x]) => `<a href="${h}">${esc(x)}</a>`).join('')}</nav>
<a class="langue" href="${pages[autre]}" lang="${autre}" hreflang="${autre}">${t.autreLangue}</a>
<a class="btn noir" href="${lien('/')}">${esc(t.commander)}</a>
</div></header>
<main id="contenu">
<section class="hero"><div class="mots dans"><h1>${esc(t.hero.titre)}</h1><p class="chapeau">${esc(t.hero.texte)}</p>
<div class="actions"><a class="btn noir" href="${lien('/')}">${esc(t.hero.principal)}</a><a class="btn trait" href="${lien('/envoyer')}">${esc(t.hero.second)}</a></div>
<p class="note">${esc(t.hero.note)} <a href="#application">${esc(t.hero.application)}</a></p></div>
<div class="cadre"><img src="${f}img/hero.webp" width="1500" height="1333" fetchpriority="high" alt="${esc(t.hero.image)}"></div></section>

<section class="bande" id="fonctionnement"><div class="dans"><h2>${esc(t.etapes.titre)}</h2>
<ol class="pas">${t.etapes.liste.map(([e, h, p]) => `<li><div class="scene">${tel(e)}</div><div><h3>${esc(h)}</h3><p>${esc(p)}</p></div></li>`).join('')}</ol></div></section>

<section class="bande colis" id="colis"><div class="dans duo">
<img class="objet" src="${f}img/box.webp" width="1100" height="748" loading="lazy" alt="${esc(t.colis.image)}">
<div><h2>${esc(t.colis.titre)}</h2><p class="chapeau">${esc(t.colis.texte)}</p>
<ul class="lignes">${t.colis.liste.map(([h, p]) => `<li><h3>${esc(h)}</h3><p>${esc(p)}</p></li>`).join('')}</ul>
<div class="actions"><a class="btn noir" href="${lien('/envoyer')}">${esc(t.colis.bouton)}</a></div></div></div></section>

<section class="bande confiance" id="confiance"><div class="dans duo inverse">
<div class="coffre"><img src="${f}img/lock.webp" width="523" height="620" loading="lazy" alt="${esc(t.confiance.image)}"><div class="code" aria-hidden="true"><b>4</b><b>8</b><b>2</b><b>7</b></div></div>
<div><h2>${esc(t.confiance.titre)}</h2><p class="chapeau">${esc(t.confiance.texte)}</p>
<ul class="points">${t.confiance.liste.map(([h, p]) => `<li><h3>${esc(h)}</h3><p>${esc(p)}</p></li>`).join('')}</ul></div></div></section>
${pro('livreurs', 'vert', 'course', '/signup?as=livreur', '')}
${pro('boutiques', 'bleu', 'stats', '/signup?as=boutique', 'inverse')}

<section class="bande pro appli" id="application"><div class="dans duo">
<div><h2>${esc(t.application.titre)}</h2><p class="chapeau">${esc(t.application.texte)}</p>
<div class="actions"><a class="btn noir" href="${f}wassalli.apk" download="wassalli.apk" type="application/vnd.android.package-archive">${esc(t.application.bouton)}</a></div><p class="note">${esc(t.application.fiche)}</p>
<ol class="lignes">${t.application.etapes.map(([h, p]) => `<li><h3>${esc(h)}</h3><p>${esc(p)}</p></li>`).join('')}</ol>
<p class="note">${esc(t.application.iphone)}</p>
<div class="qr"><img src="${f}img/qr-${langue}.svg" width="116" height="116" loading="lazy" alt=""><p>${esc(t.application.qr)}</p></div></div>
${tel('accueil')}</div></section>

<section class="bande" id="videos"><div class="dans"><h2>${esc(t.videos.titre)}</h2><p class="chapeau">${esc(t.videos.texte)}</p></div>
<ul class="films">${t.videos.liste
    .map(
      ([v, h]) =>
        `<li><div class="film"><video src="${f}video/${v}-${langue}.mp4" poster="${f}video/${v}-${langue}.webp" preload="none" playsinline></video><button type="button" aria-label="${esc(`${t.videos.lire} : ${h}`)}"><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 2l18 10L4 22z" fill="#111a29"/></svg></span></button></div><h3>${esc(h)}</h3></li>`,
    )
    .join('')}</ul></section>

<section class="bande faq" id="questions"><div class="dans duo"><div><h2>${esc(t.questions.titre)}</h2><p class="chapeau">${esc(t.contact.texte)}</p>
<div class="actions"><a class="btn noir" id="contact" href="${whatsapp}" target="_blank" rel="noopener">${esc(t.contact.bouton)}</a></div><p class="note"><bdi dir="ltr">${CONTACT.affichage}</bdi></p></div>
<div>${t.questions.liste.map(([q, r], i) => `<details${i ? '' : ' open'}><summary>${esc(q)}</summary><p>${esc(r)}</p></details>`).join('')}</div></div></section>

<section class="bande fin"><div class="dans"><h2>${esc(t.fin.titre)}</h2><a class="btn noir" href="${lien('/')}">${esc(t.fin.bouton)}</a></div></section>
</main>
<footer class="pied"><div class="dans"><a class="logo" href="#haut">${LOGO('#ff5a1f', '#fff')}<bdi>Wassalli</bdi></a><p>${esc(t.pied.texte)}</p>
<a href="${pages[autre]}" lang="${autre}">${t.autreLangue}</a><a href="${whatsapp}" target="_blank" rel="noopener">WhatsApp :&nbsp;<bdi dir="ltr">${CONTACT.affichage}</bdi></a><a href="${lien('/login')}">${esc(t.pied.connexion)}</a><a href="${lien('/confidentialite')}">${esc(t.pied.confidentialite)}</a><a href="#haut">${esc(t.pied.haut)}</a></div></footer>
<script>
// L'application s'ouvre dans la langue de cette page (même cookie que lib/i18n/core.ts)
for (const a of document.querySelectorAll('.btn, .pied a'))
  a.addEventListener('click', () => { document.cookie = 'lang=${langue};path=/;max-age=31536000;samesite=lax' })
// Une seule vidéo à la fois ; les commandes du lecteur arrivent au premier clic
const films = [...document.querySelectorAll('.film')]
for (const film of films) {
  const video = film.querySelector('video'), bouton = film.querySelector('button')
  bouton.addEventListener('click', () => { bouton.remove(); video.controls = true; video.play().catch(() => {}); video.focus() })
  video.addEventListener('play', () => { for (const x of films) { const v = x.querySelector('video'); if (v !== video) v.pause() } })
}
</script>
</body>
</html>
`
}
