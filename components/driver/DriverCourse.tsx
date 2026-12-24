"use client";

import { Camera, Check, Navigation, PackageCheck, Phone } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { confirmDelivery, markPickedUp } from "@/app/actions/driver";
import { StopCourse } from "@/components/driver/StopCourse";
import { PurchaseForm } from "@/components/errand/PurchaseForm";
import { MapView } from "@/components/map/MapView";
import { DriverConfirmClient } from "@/components/orders/ConfirmClient";
import { PersonCard } from "@/components/profile/PersonCard";
import { RateOrderForm } from "@/components/ratings/RateOrderForm";
import {
  errorBox,
  inputClass,
  primaryButton,
} from "@/components/shop/boutique-ui";
import { useLocale, useT } from "@/components/i18n/LocaleProvider";
import { formatSchedule } from "@/lib/errand/schedule";
import { dateLocale } from "@/lib/i18n/core";
import { useWakeLock } from "@/hooks/useWakeLock";
import { formatAccuracy, isApproximate } from "@/lib/geo/accuracy";
import type { MapMarker } from "@/lib/geo/map-markers";
import { remainingRoute } from "@/lib/geo/movement";
import { formatKm } from "@/lib/geo/distance";
import { defaultPositionSource } from "@/lib/geo/position-source";
import { useNativeApp } from "@/lib/native/app";
import {
  startPositionSender,
  type Fix,
  type PositionSource,
} from "@/lib/geo/position-sender";
import {
  formatDuration,
  getRoute,
  profileForVehicle,
  type RouteResult,
} from "@/lib/geo/route";
import { needsPurchase } from "@/lib/errand/purchase";
import { formatDzd } from "@/lib/money";
import { DELIVERY_PHOTOS_BUCKET, deliveryPhotoPath } from "@/lib/photos";
import { uploadPhoto } from "@/lib/photos-upload";
import { promoPoints } from "@/lib/points";
import type { Course } from "@/lib/queries/courses";
import type { MyRating, UserCard } from "@/lib/queries/user-cards";
import type { LatLng } from "@/lib/types";

const ROUTE_REFRESH_MS = 30_000;

function mapsLink(to: LatLng): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${to.lat},${to.lng}&travelmode=driving`;
}

type Props = {
  course: Course;
  driverId: string;
  vehicle: string;
  initialPosition: Fix | null;
  /** Fiche du client : prénom, note, commandes reçues. */
  customer?: UserCard;
  /** Ma note sur ce client, une fois la course livrée. */
  myRating?: MyRating | null;
  /** Repère et photo de la porte, donnés par le client. */
  place?: { landmark: string; photoUrl: string | null } | null;
};

/** Écran de course du livreur : carte, itinéraire, récupération, livraison avec code. */
export function DriverCourse({
  course,
  driverId,
  vehicle,
  initialPosition,
  customer,
  myRating = null,
  place = null,
}: Props) {
  const router = useRouter();
  const t = useT();
  const locale = useLocale();
  const active = course.status === "assigned" || course.status === "picked_up";
  const [position, setPosition] = useState<Fix | null>(initialPosition);
  const positionRef = useRef<LatLng | null>(position);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [route, setRoute] = useState<RouteResult | null>(null);
  const screenOn = useWakeLock(active);
  const native = useNativeApp();

  const errand = course.kind === "errand";
  const shop: LatLng | null = course.pickup
    ? { lat: course.pickup.lat, lng: course.pickup.lng }
    : null;
  const client: LatLng = { lat: course.delivery_lat, lng: course.delivery_lng };
  const target = course.status === "assigned" && shop ? shop : client;

  // Position : envoyée au client et à la boutique (toutes les 5 s) pendant la course
  useEffect(() => {
    if (!active) return;
    const base = defaultPositionSource({
      title: t("Course en cours"),
      message: t("Le client suit votre position jusqu’à la livraison."),
    });
    const tapped: PositionSource = {
      watch: (cb, onError) =>
        base.watch((p) => {
          positionRef.current = p;
          setPosition(p);
          setGpsError(null);
          cb(p);
        }, onError),
    };
    return startPositionSender(course.id, driverId, {
      source: tapped,
      onError: setGpsError,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- t ne sert qu'au texte de la notification
  }, [active, course.id, driverId]);

  // Itinéraire vers la prochaine étape, rafraîchi toutes les 30 s (quota ORS)
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const refresh = async () => {
      const from =
        positionRef.current ?? (course.status === "picked_up" ? shop : null);
      if (!from) return;
      const r = await getRoute(from, target, profileForVehicle(vehicle));
      if (!cancelled && r) setRoute(r);
    };
    void refresh();
    const timer = setInterval(refresh, ROUTE_REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recalcul à chaque étape, la position est lue via positionRef
  }, [active, course.status, target.lat, target.lng, vehicle]);

  const markers = useMemo(() => {
    const list: MapMarker[] = [
      {
        ...client,
        id: "home",
        icon: "home",
        label: `${t("Client :")} ${t(course.delivery_address)}`,
      },
    ];
    if (shop)
      list.push({
        ...shop,
        id: "shop",
        icon: "shop",
        caption: errand ? t("Départ") : course.pickup?.name,
        label: errand
          ? `${t("Départ :")} ${t(course.pickup?.address ?? "")}`
          : `${t("Boutique :")} ${course.pickup?.name ?? ""}`,
      });
    if (position) {
      const label = isApproximate(position.accuracy)
        ? t("Vous (position approximative)")
        : t("Vous");
      list.push({
        lat: position.lat,
        lng: position.lng,
        label,
        id: "driver",
        icon: "driver",
      });
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- shop et client viennent de la course, stable
  }, [position, course.id]);

  // Le livreur et sa prochaine étape ; une position très imprécise ne dézoome pas la carte
  const nearTarget = position && !isApproximate(position.accuracy) ? position : null;
  const fit = nearTarget ? [nearTarget, target] : shop ? [shop, client] : [client];
  const line =
    route && nearTarget ? remainingRoute(route.geometry, nearTarget) : (route?.geometry ?? null);

  if (course.status === "delivered") {
    return (
      <>
        <section className="flex flex-col gap-3 card p-4">
          <h1 className="text-3xl leading-tight font-bold text-balance">{t("Course livrée")}</h1>
          {errand ? (
            <p>
              {t("Vous gardez toute la somme encaissée :")}{" "}
              <strong>{formatDzd(course.driver_amount_dzd, t)}</strong>.
            </p>
          ) : (
            <p>
              {t(course.shop_paid_at ? "{shop} a confirmé avoir reçu {amount}." : "Remettez {amount} à {shop}.", {
                amount: formatDzd(course.shop_amount_dzd, t),
                shop: course.shop?.name ?? t("la boutique"),
              })}{" "}
              {t("Votre part :")}{" "}
              <strong>{formatDzd(course.driver_amount_dzd, t)}</strong>.
            </p>
          )}
          {course.delivery_discount_dzd > 0 && (
            <p>
              {t("Code promo du client, rendu en points")} :{" "}
              <strong>{t("{n} points", { n: promoPoints(course.delivery_discount_dzd) })}</strong>
            </p>
          )}
          <Link
            href="/livreur/offers"
            className="btn-primary"
          >
            {t("Voir d’autres courses")}
          </Link>
        </section>
        {customer?.is_guest ? (
          <p className="text-sm text-zinc-500">
            {t("Ce client a commandé sans compte : il ne peut pas être noté.")}
          </p>
        ) : (
          <RateOrderForm
            orderId={course.id}
            who={
              customer?.first_name
                ? t("le client ({name})", { name: customer.first_name })
                : t("le client")
            }
            existing={myRating}
          />
        )}
      </>
    );
  }

  // Annulée par le support ou livraison impossible : plus rien à livrer
  if (!active) {
    return (
      <section className="flex flex-col gap-3 card p-4">
        <h1 className="text-3xl leading-tight font-bold text-balance">
          {course.status === "failed" ? t("Livraison impossible") : t("Course annulée")}
        </h1>
        {course.cancel_reason && (
          <p>
            {t("Motif :")} {t(course.cancel_reason)}
          </p>
        )}
        {course.picked_up_at && !errand && (
          <p>{t("Rapportez la commande à {shop}.", { shop: course.shop?.name ?? t("la boutique") })}</p>
        )}
        <Link href="/livreur/offers" className="btn-primary">
          {t("Voir d’autres courses")}
        </Link>
      </section>
    );
  }

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl leading-tight font-bold text-balance">
          {course.status === "assigned"
            ? t("Récupérer la commande")
            : t("Livrer le client")}
        </h1>
        <p className="text-sm text-zinc-500">
          {t("Étape {n} sur 2", { n: course.status === "assigned" ? 1 : 2 })}
          {route &&
            ` · ${formatKm(route.distanceMeters / 1000, t)} · ${t("environ")} ${formatDuration(route.durationSeconds, t)}`}
        </p>
        {course.scheduled_for && (
          <p className="text-sm font-medium text-amber-800 dark:text-amber-300">
            {t("Course programmée pour {when}", { when: formatSchedule(course.scheduled_for, dateLocale(locale)) })}
          </p>
        )}
      </header>

      {active && !screenOn && !native && (
        <p className="rounded-xl bg-brand-soft px-3 py-2 text-sm">
          {t("Gardez cette page ouverte pour que le client voie votre position.")}
        </p>
      )}
      {position && isApproximate(position.accuracy) && (
        <p
          role="note"
          className="rounded-xl bg-amber-100 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200"
        >
          {t("Position approximative ({accuracy}). Activez le GPS de votre téléphone.", { accuracy: formatAccuracy(position.accuracy!, t) })}
        </p>
      )}
      {gpsError && (
        <p role="alert" className={errorBox}>
          {t(gpsError)}
        </p>
      )}

      <MapView
        center={position ?? target}
        markers={markers}
        route={line}
        fit={fit}
        className="h-[45svh] min-h-72 rounded-3xl!"
      />

      <PersonCard card={customer} fallback={t("Client")} compact />

      <section className="card flex flex-col gap-1 p-4 text-sm">
        {course.status === "assigned" ? (
          <>
            <p className="font-medium">
              {errand ? t("Point de départ") : course.pickup?.name}
            </p>
            <p className="text-zinc-600 dark:text-zinc-400">
              {t(course.pickup?.address ?? "")}
            </p>
            {errand && course.item_description && !course.purchase_budget_dzd && (
              <p>{t("À récupérer :")} {course.item_description}</p>
            )}
            {course.pickup?.phone && (
              <a
                href={`tel:${course.pickup.phone}`}
                className="btn-ghost mt-2"
              >
                <Phone aria-hidden className="h-5 w-5" />
                {errand ? t("Appeler au départ") : t("Appeler la boutique")} (
                {course.pickup.phone})
              </a>
            )}
          </>
        ) : (
          <>
            <p className="font-medium">{t(course.delivery_address)}</p>
            {course.notes && (
              <p className="text-zinc-600 dark:text-zinc-400">
                {t("Indications :")} {course.notes}
              </p>
            )}
            {place?.landmark && (
              <p>
                <span className="font-medium">{t("Repère :")}</span> <bdi>{place.landmark}</bdi>
              </p>
            )}
            {place?.photoUrl && (
              <a href={place.photoUrl} target="_blank" rel="noopener noreferrer" title={t("Ouvrir en grand")}>
                {/* eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire, pas d'optimisation */}
                <img src={place.photoUrl} alt={t("Photo de la porte")} className="mt-1 h-48 w-full rounded-xl object-cover" />
              </a>
            )}
            {course.recipient_phone && (
              <a
                href={`tel:${course.recipient_phone}`}
                className="btn-ghost mt-2"
              >
                <Phone aria-hidden className="h-5 w-5" />
                {t("Appeler le destinataire")} ({course.recipient_phone})
              </a>
            )}
            {!course.recipient_phone && course.customer_phone && (
              <a
                href={`tel:${course.customer_phone}`}
                className="btn-ghost mt-2"
              >
                <Phone aria-hidden className="h-5 w-5" />
                {t("Appeler le client")} ({course.customer_phone})
              </a>
            )}
          </>
        )}
        <a
          href={mapsLink(target)}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-ghost mt-2"
        >
          <Navigation aria-hidden className="h-5 w-5" />
          {t("Ouvrir dans Google Maps")}
        </a>
      </section>

      <dl className="grid grid-cols-[1fr_auto] gap-x-2 items-baseline gap-y-1.5 card p-4">
        <dt>{t("À encaisser auprès du client")}</dt>
        <dd className="text-end text-2xl font-extrabold tabular-nums">
          {formatDzd(course.total_dzd, t)}
        </dd>
        {!errand && (
          <>
            <dt>{t("À remettre à la boutique")}</dt>
            <dd className="text-end tabular-nums">
              {formatDzd(course.shop_amount_dzd, t)}
            </dd>
          </>
        )}
        {course.purchase_amount_dzd != null && (
          <>
            <dt>{t("Dont achats avancés (ticket)")}</dt>
            <dd className="text-end tabular-nums">
              {formatDzd(course.purchase_amount_dzd, t)}
            </dd>
          </>
        )}
        {needsPurchase(course) && (
          <>
            <dt>{t("Achats (à rembourser par le client)")}</dt>
            <dd className="text-end tabular-nums">
              {t("jusqu’à {amount}", { amount: formatDzd(course.purchase_budget_dzd ?? 0, t) })}
            </dd>
          </>
        )}
        <dt>{t("Votre part (livraison)")}</dt>
        <dd className="text-end font-semibold tabular-nums text-link">
          {formatDzd(course.driver_amount_dzd - (course.purchase_amount_dzd ?? 0), t)}
        </dd>
        {course.delivery_discount_dzd > 0 && (
          <>
            <dt>{t("Code promo du client, rendu en points")}</dt>
            <dd className="text-end tabular-nums text-link">
              {t("{n} points", { n: promoPoints(course.delivery_discount_dzd) })}
            </dd>
          </>
        )}
      </dl>

      {course.status === "assigned" && course.needs_confirmation ? (
        <DriverConfirmClient orderId={course.id} phone={course.customer_phone ?? null} />
      ) : course.status === "assigned" && needsPurchase(course) ? (
        <PurchaseForm
          orderId={course.id}
          budgetDzd={course.purchase_budget_dzd ?? 0}
          list={course.item_description}
        />
      ) : course.status === "assigned" ? (
        <PickupButton orderId={course.id} onDone={() => router.refresh()} />
      ) : (
        <DeliveryForm
          orderId={course.id}
          total={course.total_dzd}
          onDone={() => router.refresh()}
        />
      )}
      <StopCourse
        orderId={course.id}
        canRelease={course.status === "assigned" && course.purchase_amount_dzd == null}
      />
    </>
  );
}

function PickupButton({
  orderId,
  onDone,
}: {
  orderId: string;
  onDone: () => void;
}) {
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex flex-col gap-2">
      {error && (
        <p role="alert" className={errorBox}>
          {t(error)}
        </p>
      )}
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            const result = await markPickedUp(orderId);
            if (result.error) setError(result.error);
            else onDone();
          })
        }
        className={`${primaryButton} min-h-14 text-lg`}
      >
        <PackageCheck aria-hidden className="h-6 w-6" />
        {pending ? t("Enregistrement…") : t("J’ai récupéré la commande")}
      </button>
    </div>
  );
}

function DeliveryForm({
  orderId,
  total,
  onDone,
}: {
  orderId: string;
  total: number;
  onDone: () => void;
}) {
  const t = useT();
  const [code, setCode] = useState("");
  const [cash, setCash] = useState(String(total));
  const [photo, setPhoto] = useState<"none" | "sending" | "done">("none");
  /** Prévenu une fois : il peut livrer sans photo (téléphone sans appareil, réseau trop faible). */
  const [warned, setWarned] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  async function takePhoto(file: File | undefined) {
    if (!file) return;
    setError(null);
    setPhoto("sending");
    const failed = await uploadPhoto(DELIVERY_PHOTOS_BUCKET, deliveryPhotoPath(orderId), file, true);
    setPhoto(failed ? "none" : "done");
    setError(failed);
  }

  return (
    <form
      className="flex flex-col gap-3 card p-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        if (photo !== "done" && !warned) return setWarned(true);
        startTransition(async () => {
          const result = await confirmDelivery(orderId, code, Number(cash));
          if (result.ok) onDone();
          else
            setError(
              result.remaining !== undefined && result.remaining > 0
                ? `${t(result.error)} : ${t(result.remaining > 1 ? "encore {n} essais" : "encore {n} essai", { n: result.remaining })}`
                : result.error,
            );
        });
      }}
    >
      <h2 className="text-lg font-bold">{t("Livraison")}</h2>
      <label className="btn-ghost w-full focus-within:outline-2">
        {photo === "done" ? <Check aria-hidden className="h-5 w-5" /> : <Camera aria-hidden className="h-5 w-5" />}
        {photo === "sending" ? t("Envoi de la photo…") : photo === "done" ? t("Photo ajoutée (reprendre)") : t("Photo de la commande remise")}
        <input
          type="file"
          accept="image/*"
          capture="environment"
          disabled={photo === "sending"}
          className="sr-only"
          onChange={(e) => {
            void takePhoto(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </label>
      <p className="text-sm text-zinc-500">
        {t("Montrez la commande devant la porte, sans photographier le client. Elle vous protège en cas de litige.")}
      </p>
      <label className="flex flex-col gap-1 text-sm">
        {t("Code donné par le client (4 chiffres)")}
        <input
          value={code}
          onChange={(e) =>
            setCode(e.target.value.replace(/\D/g, "").slice(0, 4))
          }
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{4}"
          maxLength={4}
          required
          className={`${inputClass} min-h-16 text-center font-mono text-3xl tracking-[0.5em]`}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t("Montant reçu en espèces (DA)")}
        <input
          value={cash}
          onChange={(e) => setCash(e.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          required
          className={`${inputClass} tabular-nums`}
        />
      </label>
      {Number(cash) !== total && cash !== "" && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {t("Le total de la commande est {total}.", { total: formatDzd(total, t) })}
        </p>
      )}
      {error && (
        <p role="alert" className={errorBox}>
          {t(error)}
        </p>
      )}
      {warned && photo !== "done" && (
        <p role="alert" className="rounded-xl bg-amber-100 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          {t("Pas de photo : en cas de litige, rien ne prouvera la livraison. Prenez-la, ou confirmez sans photo.")}
        </p>
      )}
      <button
        type="submit"
        disabled={pending || photo === "sending" || code.length !== 4}
        className={`${primaryButton} min-h-14 text-lg`}
      >
        {pending
          ? t("Vérification…")
          : warned && photo !== "done"
            ? t("Confirmer sans photo")
            : t("Confirmer la livraison")}
      </button>
      <p className="text-sm text-zinc-500">
        {t("5 essais maximum.")}
      </p>
    </form>
  );
}
