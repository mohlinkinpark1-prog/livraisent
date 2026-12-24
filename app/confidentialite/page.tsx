import CONTACT from '@/lib/contact.json'
import { getLocale, pageTitle } from '@/lib/i18n/server'

export const generateMetadata = pageTitle('Confidentialité')

/** Les deux langues à la suite : la page a une seule adresse, demandée par Meta et les boutiques d'applications. */
const TEXTS = [
  {
    lang: 'fr',
    title: 'Confidentialité',
    intro: 'Wassalli est un service de livraison locale en Algérie. Cette page explique quelles informations nous utilisons et pourquoi.',
    sections: [
      ['Ce que nous gardons', [
        'Votre nom, votre téléphone et, si vous créez un compte, votre e-mail.',
        'Vos commandes : adresses, produits, montants, avis et messages échangés avec le livreur.',
        'Si vous les ajoutez : un repère et une photo de votre porte, pour aider le livreur. Une photo qui n’est plus utilisée est effacée automatiquement.',
        'La photo de la commande remise, prise par le livreur. Elle est effacée après 90 jours.',
        'Pour les boutiques : le nom, l’adresse, le téléphone et les produits.',
        'Pour les livreurs : le véhicule, les documents d’identité à vérifier et la position GPS quand ils sont en ligne ou en course.',
        'Les messages envoyés à Wassalli sur WhatsApp, avec le numéro et le nom affiché. Ils sont effacés après 90 jours.',
      ]],
      ['À quoi cela sert', [
        'Préparer, livrer et suivre les commandes.',
        'Vérifier qu’un numéro de téléphone est bien celui du client, grâce au message WhatsApp qu’il envoie.',
        'Répondre à vos questions et traiter les signalements.',
      ]],
      ['Qui voit ces informations', [
        'La boutique et le livreur de votre commande voient ce qu’il faut pour la préparer et la livrer. Le client voit la position du livreur pendant sa course.',
        'Le repère et la photo de votre porte ne sont montrés qu’à votre livreur, pendant la course. La boutique ne les voit pas.',
        'Pour un colis, la personne qui a le lien de suivi voit l’avancement, les prénoms de l’expéditeur et du livreur, et la position du livreur pendant le trajet. Elle ne voit ni adresse ni téléphone. Le lien s’éteint 24 heures après la fin.',
        'L’équipe Wassalli, pour aider et vérifier.',
        'Nos prestataires techniques : l’hébergement du site et de la base de données, les cartes et les itinéraires, les notifications, et Meta pour WhatsApp.',
        'Nous ne vendons pas vos informations.',
      ]],
      ['Supprimer vos informations', [
        'Dans l’application : « Mon compte », puis « Supprimer le compte ». Le nom, le téléphone, l’e-mail et les documents sont effacés. Les commandes passées restent, sans votre nom.',
        `Sans compte, ou pour toute question : écrivez-nous sur WhatsApp au ${CONTACT.affichage}.`,
      ]],
    ],
    updated: 'Mise à jour : 24 décembre 2026',
  },
  {
    lang: 'ar',
    title: 'الخصوصية',
    intro: 'وصّلي خدمة توصيل محلية في الجزائر. توضّح هذه الصفحة المعلومات التي نستعملها وسبب ذلك.',
    sections: [
      ['ما نحتفظ به', [
        'اسمك ورقم هاتفك، وبريدك الإلكتروني إذا أنشأت حسابًا.',
        'طلباتك: العناوين والمنتجات والمبالغ والتقييمات والرسائل المتبادلة مع عامل التوصيل.',
        'إذا أضفتهما: علامة مميزة وصورة لبابك لمساعدة عامل التوصيل. تُحذف الصورة تلقائيًا عندما لا تعود مستعملة.',
        'صورة الطلب عند التسليم، يلتقطها عامل التوصيل. تُحذف بعد 90 يومًا.',
        'للمتاجر: الاسم والعنوان والهاتف والمنتجات.',
        'لعمال التوصيل: المركبة ووثائق الهوية للتحقق والموقع الجغرافي عندما يكونون متصلين أو في توصيلة.',
        'الرسائل المرسلة إلى وصّلي على واتساب، مع الرقم والاسم الظاهر. تُحذف بعد 90 يومًا.',
      ]],
      ['لماذا نستعملها', [
        'تحضير الطلبات وتوصيلها وتتبّعها.',
        'التحقق من أن رقم الهاتف يخص الزبون فعلًا، بفضل رسالة واتساب التي يرسلها.',
        'الرد على أسئلتك ومعالجة البلاغات.',
      ]],
      ['من يرى هذه المعلومات', [
        'يرى المتجر وعامل التوصيل الخاصان بطلبك ما يلزم لتحضيره وتوصيله. ويرى الزبون موقع عامل التوصيل أثناء توصيلته.',
        'لا تظهر العلامة المميزة وصورة بابك إلا لعامل التوصيل الخاص بك أثناء التوصيلة. لا يراهما المتجر.',
        'بالنسبة للطرود، يرى من لديه رابط التتبّع مراحل التوصيل والاسم الأول للمرسل ولعامل التوصيل وموقع عامل التوصيل أثناء الطريق. لا يرى أي عنوان أو هاتف. يتوقف الرابط بعد 24 ساعة من انتهاء التوصيل.',
        'فريق وصّلي، للمساعدة والتحقق.',
        'مقدّمو الخدمات التقنية: استضافة الموقع وقاعدة البيانات، الخرائط والمسارات، الإشعارات، وشركة ميتا لواتساب.',
        'لا نبيع معلوماتك.',
      ]],
      ['حذف معلوماتك', [
        'من التطبيق: «حسابي» ثم «حذف الحساب». يُحذف الاسم والهاتف والبريد الإلكتروني والوثائق، وتبقى الطلبات السابقة دون اسمك.',
        'بدون حساب، أو لأي سؤال: راسلنا على واتساب على الرقم ' + `\u2068${CONTACT.affichage}\u2069.`,
      ]],
    ],
    updated: 'آخر تحديث: 24 ديسمبر 2026',
  },
] satisfies Array<{ lang: string; title: string; intro: string; sections: Array<[string, string[]]>; updated: string }>

export default async function PrivacyPage() {
  const locale = await getLocale()
  // La langue choisie d'abord
  const texts = [...TEXTS].sort((a, b) => Number(b.lang === locale) - Number(a.lang === locale))
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-12 px-4 py-6 sm:px-6">
      {texts.map((x) => (
        <article key={x.lang} lang={x.lang} dir={x.lang === 'ar' ? 'rtl' : 'ltr'} className="flex flex-col gap-6">
          <header className="flex flex-col gap-2">
            <h1 className="text-3xl leading-tight font-bold text-balance">{x.title}</h1>
            <p>{x.intro}</p>
          </header>
          {x.sections.map(([title, lines]) => (
            <section key={title} className="flex flex-col gap-2">
              <h2 className="text-lg font-bold">{title}</h2>
              <ul className="flex list-disc flex-col gap-1 ps-5">
                {lines.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </section>
          ))}
          <p className="text-sm text-zinc-500">{x.updated}</p>
        </article>
      ))}
    </main>
  )
}
